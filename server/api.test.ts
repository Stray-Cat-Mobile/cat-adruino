import assert from 'node:assert/strict';
import http from 'node:http';
import process from 'node:process';
import { after, before, describe, it } from 'node:test';
import { createApp, type AppInstance } from '../server.ts';
import { getAiStatus, sanitizeApiKey } from './geminiService.ts';
import { createStore, normalizeProgress } from './store.ts';
import type { ChatMessage, PersistedProgress, QuizQuestion, ServerHealth } from '../src/types/app.ts';

interface HttpJsonResponse<T = unknown> {
  status: number;
  headers: http.IncomingHttpHeaders;
  body: T;
}

function requestJson<T = unknown>(
  baseUrl: string,
  method: string,
  urlPath: string,
  options: {
    headers?: Record<string, string>;
    body?: unknown;
  } = {},
): Promise<HttpJsonResponse<T>> {
  return new Promise((resolve, reject) => {
    const target = new URL(urlPath, baseUrl);
    const payload = options.body !== undefined ? JSON.stringify(options.body) : undefined;

    const reqHeaders: Record<string, string> = {
      ...(options.headers ?? {}),
    };
    if (payload !== undefined) {
      reqHeaders['Content-Type'] = 'application/json';
      reqHeaders['Content-Length'] = String(Buffer.byteLength(payload));
    }

    const req = http.request(
      target,
      {
        method,
        headers: reqHeaders,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => {
          const raw = Buffer.concat(chunks).toString('utf8');
          let parsed: unknown = raw;
          if (raw.length > 0) {
            try {
              parsed = JSON.parse(raw);
            } catch {
              parsed = raw;
            }
          }
          resolve({
            status: res.statusCode ?? 0,
            headers: res.headers,
            body: parsed as T,
          });
        });
      },
    );

    req.on('error', reject);
    if (payload !== undefined) {
      req.write(payload);
    }
    req.end();
  });
}

async function withOfflineGeminiEnv<T>(fn: () => Promise<T>): Promise<T> {
  const prevKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  try {
    return await fn();
  } finally {
    if (prevKey !== undefined) {
      process.env.GEMINI_API_KEY = prevKey;
    }
  }
}

describe('ESP32 Lab Express API', () => {
  let appInstance: AppInstance;
  let server: http.Server;
  let baseUrl = '';
  let prevDisableHmr: string | undefined;

  before(async () => {
    prevDisableHmr = process.env.DISABLE_HMR;
    process.env.DISABLE_HMR = 'true';
    appInstance = await createApp({ forceMemory: true });
    server = http.createServer(appInstance.app);
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = server.address();
    assert.ok(addr && typeof addr === 'object');
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => {
        if (err) reject(err);
        else resolve();
      });
    });
    await appInstance.close();
    if (prevDisableHmr === undefined) {
      delete process.env.DISABLE_HMR;
    } else {
      process.env.DISABLE_HMR = prevDisableHmr;
    }
    assert.equal(appInstance.store.isConnected(), false);
  });

  it('serves health check and CORS headers for app://localhost and localhost origins', async () => {
    const res = await requestJson<ServerHealth>(baseUrl, 'GET', '/api/health', {
      headers: { Origin: 'app://localhost' },
    });

    assert.equal(res.status, 200);
    assert.equal(res.headers['access-control-allow-origin'], 'app://localhost');
    assert.equal(res.body.ok, true);
    assert.equal(res.body.dbType, 'memory');
    assert.equal(res.body.dbConnected, true);
    assert.equal(typeof res.body.aiConfigured, 'boolean');
    assert.equal(typeof res.body.aiModel, 'string');
    assert.equal(res.body.version, '1.0.0');

    const preflight = await requestJson(baseUrl, 'OPTIONS', '/api/progress', {
      headers: {
        Origin: 'http://localhost:5173',
        'Access-Control-Request-Method': 'PUT',
        'Access-Control-Request-Headers': 'Content-Type, X-Session-Token',
      },
    });
    assert.equal(preflight.status, 204);
    assert.equal(preflight.headers['access-control-allow-origin'], 'http://localhost:5173');
    assert.ok(
      String(preflight.headers['access-control-allow-headers']).includes('X-Session-Token'),
    );
  });

  it('bootstraps fresh session and isolates sessions via header, query, and cookie', async () => {
    const defaultRes = await requestJson<{
      sessionId: string;
      progress: PersistedProgress;
      chatMessages: ChatMessage[];
      health: ServerHealth;
    }>(baseUrl, 'GET', '/api/bootstrap');

    assert.equal(defaultRes.status, 200);
    assert.equal(defaultRes.body.sessionId, 'default-learner');
    assert.deepEqual(defaultRes.body.progress.completedLessonIds, []);
    assert.equal(defaultRes.body.progress.streakDays, 0);
    assert.equal(defaultRes.body.progress.quizzesCompleted, 0);
    assert.deepEqual(defaultRes.body.progress.unlockedAchievementIds, []);
    assert.deepEqual(defaultRes.body.chatMessages, []);
    assert.equal(defaultRes.body.health.ok, true);

    const querySessionRes = await requestJson<{ sessionId: string }>(
      baseUrl,
      'GET',
      '/api/bootstrap?sessionId=query-user-1',
    );
    assert.equal(querySessionRes.status, 200);
    assert.equal(querySessionRes.body.sessionId, 'query-user-1');

    const cookieSessionRes = await requestJson<{ sessionId: string }>(
      baseUrl,
      'GET',
      '/api/bootstrap',
      {
        headers: { Cookie: 'foo=bar; esp32lab_session=cookie-user-2' },
      },
    );
    assert.equal(cookieSessionRes.status, 200);
    assert.equal(cookieSessionRes.body.sessionId, 'cookie-user-2');
  });

  it('saves progress, updates settings safely, computes achievements, and resets cleanly', async () => {
    const token = 'progress-session';

    const saveRes = await requestJson<{ progress: PersistedProgress }>(
      baseUrl,
      'PUT',
      '/api/progress',
      {
        headers: { 'X-Session-Token': token },
        body: {
          completedLessonIds: ['lesson-1', 'lesson-2', 'lesson-3'],
          bookmarkedLessonIds: ['lesson-3'],
          checkedWiresByLesson: { 'lesson-1': ['3V3', 'GPIO2'] },
          passedCheckpointIds: ['lesson-1'],
          streakDays: 7,
          settings: {
            displayName: 'Mèo Con',
            learningGoal: 'iot',
            onboardingCompleted: true,
            customGeminiKey: 'secret-should-not-persist',
          },
        },
      },
    );

    assert.equal(saveRes.status, 200);
    assert.deepEqual(saveRes.body.progress.completedLessonIds, [
      'lesson-1',
      'lesson-2',
      'lesson-3',
    ]);
    assert.deepEqual(saveRes.body.progress.checkedWiresByLesson['lesson-1'], ['3V3', 'GPIO2']);
    assert.equal(saveRes.body.progress.settings.displayName, 'Mèo Con');
    assert.equal(saveRes.body.progress.settings.learningGoal, 'iot');
    assert.equal(saveRes.body.progress.settings.onboardingCompleted, true);
    assert.equal(saveRes.body.progress.settings.customGeminiKey, '');
    assert.ok(saveRes.body.progress.unlockedAchievementIds.includes('first-spark'));
    assert.ok(saveRes.body.progress.unlockedAchievementIds.includes('gpio-master'));
    assert.ok(saveRes.body.progress.unlockedAchievementIds.includes('streak-7'));

    const resetRes = await requestJson<{ progress: PersistedProgress }>(
      baseUrl,
      'POST',
      '/api/progress/reset',
      {
        headers: { 'X-Session-Token': token },
        body: {},
      },
    );

    assert.equal(resetRes.status, 200);
    assert.deepEqual(resetRes.body.progress.completedLessonIds, []);
    assert.deepEqual(resetRes.body.progress.bookmarkedLessonIds, []);
    assert.deepEqual(resetRes.body.progress.checkedWiresByLesson, {});
    assert.deepEqual(resetRes.body.progress.passedCheckpointIds, []);
    assert.deepEqual(resetRes.body.progress.quizHistory, []);
    assert.deepEqual(resetRes.body.progress.labRuns, []);
    assert.deepEqual(resetRes.body.progress.unlockedAchievementIds, []);
    assert.equal(resetRes.body.progress.streakDays, 0);
    assert.equal(resetRes.body.progress.quizzesCompleted, 0);
    assert.equal(resetRes.body.progress.settings.displayName, 'Mèo Con');

    const fullResetRes = await requestJson<{ progress: PersistedProgress }>(
      baseUrl,
      'POST',
      '/api/progress/reset',
      {
        headers: { 'X-Session-Token': token },
        body: { keepDisplayName: false },
      },
    );
    assert.equal(fullResetRes.status, 200);
    assert.equal(fullResetRes.body.progress.settings.displayName, 'Kỹ Sư Tập Sự');
  });

  it('records quiz attempts, increments streak across days, and unlocks quiz-ace', async () => {
    const token = 'quiz-session';

    const day1 = await requestJson<{ progress: PersistedProgress }>(
      baseUrl,
      'POST',
      '/api/quiz/submit',
      {
        headers: { 'X-Session-Token': token },
        body: {
          mode: 'daily',
          topic: 'ADC & DAC',
          score: 2,
          total: 3,
          durationSeconds: 30,
          createdAt: '2026-12-10T10:00:00.000Z',
        },
      },
    );

    assert.equal(day1.status, 200);
    assert.equal(day1.body.progress.quizzesCompleted, 1);
    assert.equal(day1.body.progress.streakDays, 1);
    assert.equal(day1.body.progress.quizHistory.length, 1);
    assert.equal(day1.body.progress.unlockedAchievementIds.includes('quiz-ace'), false);

    const sameDay = await requestJson<{ progress: PersistedProgress }>(
      baseUrl,
      'POST',
      '/api/quiz/submit',
      {
        headers: { 'X-Session-Token': token },
        body: {
          mode: 'topic',
          topic: 'PWM & Servo',
          score: 3,
          total: 3,
          durationSeconds: 22,
          createdAt: '2026-12-10T18:00:00.000Z',
        },
      },
    );
    assert.equal(sameDay.status, 200);
    assert.equal(sameDay.body.progress.quizzesCompleted, 2);
    assert.equal(sameDay.body.progress.streakDays, 1);
    assert.ok(sameDay.body.progress.unlockedAchievementIds.includes('quiz-ace'));

    const nextDay = await requestJson<{ progress: PersistedProgress }>(
      baseUrl,
      'POST',
      '/api/quiz/submit',
      {
        headers: { 'X-Session-Token': token },
        body: {
          mode: 'timed',
          topic: 'I2C / SPI / UART',
          score: 3,
          total: 3,
          durationSeconds: 18,
          createdAt: '2026-12-11T09:00:00.000Z',
        },
      },
    );
    assert.equal(nextDay.status, 200);
    assert.equal(nextDay.body.progress.quizzesCompleted, 3);
    assert.equal(nextDay.body.progress.streakDays, 2);
  });

  it('records lab runs and unlocks sensor-builder and iot-explorer', async () => {
    const token = 'lab-session';

    const dhtRun = await requestJson<{ progress: PersistedProgress }>(
      baseUrl,
      'POST',
      '/api/lab/run',
      {
        headers: { 'X-Session-Token': token },
        body: {
          projectId: 'lab-dht22',
          projectTitle: 'Đọc nhiệt độ & độ ẩm DHT22',
          pin: 'GPIO4',
        },
      },
    );
    assert.equal(dhtRun.status, 200);
    assert.equal(dhtRun.body.progress.labRuns.length, 1);
    assert.equal(dhtRun.body.progress.labRuns[0].projectId, 'lab-dht22');
    assert.ok(dhtRun.body.progress.unlockedAchievementIds.includes('first-spark'));
    assert.ok(dhtRun.body.progress.unlockedAchievementIds.includes('sensor-builder'));

    const mqttRun = await requestJson<{ progress: PersistedProgress }>(
      baseUrl,
      'POST',
      '/api/lab/run',
      {
        headers: { 'X-Session-Token': token },
        body: {
          projectId: 'lab-mqtt',
          projectTitle: 'Gửi dữ liệu cảm biến lên MQTT Broker',
          pin: 'Wi-Fi',
        },
      },
    );
    assert.equal(mqttRun.status, 200);
    assert.equal(mqttRun.body.progress.labRuns.length, 2);
    assert.ok(mqttRun.body.progress.unlockedAchievementIds.includes('iot-explorer'));
  });

  it('handles offline AI chat fallback, persists chat history, and clears it cleanly', async () => {
    const token = 'chat-session';

    await withOfflineGeminiEnv(async () => {
      const chat1 = await requestJson<{
        reply: string;
        mode: string;
        messages: ChatMessage[];
      }>(baseUrl, 'POST', '/api/ai/chat', {
        headers: { 'X-Session-Token': token },
        body: {
          query: 'Tại sao không nên dùng ADC2 khi bật Wi-Fi?',
          route: 'pinout',
          selectedPin: 'GPIO34',
        },
      });

      assert.equal(chat1.status, 200);
      assert.equal(chat1.body.mode, 'offline');
      assert.ok(chat1.body.reply.includes('ADC1'));
      assert.equal(chat1.body.messages.length, 2);
      assert.equal(chat1.body.messages[0].isUser, true);
      assert.equal(chat1.body.messages[1].isUser, false);
      assert.equal(chat1.body.messages[1].mode, 'offline');

      const chat2 = await requestJson<{
        reply: string;
        mode: string;
        messages: ChatMessage[];
      }>(baseUrl, 'POST', '/api/ai/chat', {
        headers: { 'X-Session-Token': token },
        body: {
          query: 'Còn chân GPIO6 đến GPIO11 thì sao?',
          route: 'pinout',
        },
      });
      assert.equal(chat2.status, 200);
      assert.equal(chat2.body.mode, 'offline');
      assert.ok(chat2.body.reply.toLowerCase().includes('flash'));
      assert.equal(chat2.body.messages.length, 4);

      const bootstrap = await requestJson<{ chatMessages: ChatMessage[] }>(
        baseUrl,
        'GET',
        '/api/bootstrap',
        { headers: { 'X-Session-Token': token } },
      );
      assert.equal(bootstrap.status, 200);
      assert.equal(bootstrap.body.chatMessages.length, 4);

      const delRes = await requestJson<{ ok: boolean; messages: ChatMessage[] }>(
        baseUrl,
        'DELETE',
        '/api/ai/chat',
        { headers: { 'X-Session-Token': token } },
      );
      assert.equal(delRes.status, 200);
      assert.equal(delRes.body.ok, true);
      assert.deepEqual(delRes.body.messages, []);

      const bootstrapAfterDelete = await requestJson<{ chatMessages: ChatMessage[] }>(
        baseUrl,
        'GET',
        '/api/bootstrap',
        { headers: { 'X-Session-Token': token } },
      );
      assert.equal(bootstrapAfterDelete.status, 200);
      assert.deepEqual(bootstrapAfterDelete.body.chatMessages, []);
    });
  });

  it('generates offline quiz questions and explains ESP32 code cleanly', async () => {
    await withOfflineGeminiEnv(async () => {
      const quizRes = await requestJson<{ questions: QuizQuestion[]; mode: string }>(
        baseUrl,
        'POST',
        '/api/ai/generate-quiz',
        {
          body: { topic: 'PWM & Servo', count: 4 },
        },
      );
      assert.equal(quizRes.status, 200);
      assert.equal(quizRes.body.mode, 'offline');
      assert.equal(quizRes.body.questions.length, 4);
      for (const q of quizRes.body.questions) {
        assert.equal(q.options.length, 4);
        assert.ok(q.correctIndex >= 0 && q.correctIndex <= 3);
        assert.ok(q.question.length > 0);
        assert.ok(q.explanation.length > 0);
      }

      const explainRes = await requestJson<{ explanation: string; mode: string }>(
        baseUrl,
        'POST',
        '/api/ai/explain-code',
        {
          body: {
            code: 'void setup() { ledcAttach(2, 5000, 8); int v = analogRead(34); }',
            question: 'Code này có an toàn khi bật Wi-Fi không?',
          },
        },
      );
      assert.equal(explainRes.status, 200);
      assert.equal(explainRes.body.mode, 'offline');
      assert.ok(explainRes.body.explanation.includes('LEDC'));
      assert.ok(explainRes.body.explanation.includes('ADC1'));
    });
  });

  it('returns 400 for invalid payloads and 404 for unknown API paths', async () => {
    const badQuiz = await requestJson(baseUrl, 'POST', '/api/quiz/submit', {
      body: { score: -1, total: 3 },
    });
    assert.equal(badQuiz.status, 400);

    const badLab = await requestJson(baseUrl, 'POST', '/api/lab/run', {
      body: { pin: 'GPIO4' },
    });
    assert.equal(badLab.status, 400);

    const badChat = await requestJson(baseUrl, 'POST', '/api/ai/chat', {
      body: { query: '   ' },
    });
    assert.equal(badChat.status, 400);

    const badExplain = await requestJson(baseUrl, 'POST', '/api/ai/explain-code', {
      body: { code: '' },
    });
    assert.equal(badExplain.status, 400);

    const notFound = await requestJson(baseUrl, 'GET', '/api/does-not-exist');
    assert.equal(notFound.status, 404);
  });

  it('falls back cleanly to memory store when MongoDB URI is invalid', async () => {
    const fallbackStore = await createStore({ mongoUri: 'mongodb://invalid-uri-without-host' });
    try {
      assert.equal(fallbackStore.dbType, 'memory');
      assert.equal(fallbackStore.isConnected(), true);
    } finally {
      await fallbackStore.close();
      assert.equal(fallbackStore.isConnected(), false);
    }
  });

  it('completes practice stages, merges best stars/accuracy, rolls dailyXp, and unlocks stage-champion & xp-500', async () => {
    const token = 'stage-session';

    // Validate bad payloads return 400
    const badStageId = await requestJson(baseUrl, 'POST', '/api/practice/stage-complete', {
      headers: { 'X-Session-Token': token },
      body: { stageId: '   ', stars: 3, accuracy: 100, xpEarned: 50 },
    });
    assert.equal(badStageId.status, 400);

    const badStars = await requestJson(baseUrl, 'POST', '/api/practice/stage-complete', {
      headers: { 'X-Session-Token': token },
      body: { stageId: 'stage-1', stars: 4, accuracy: 90, xpEarned: 50 },
    });
    assert.equal(badStars.status, 400);

    const badAccuracy = await requestJson(baseUrl, 'POST', '/api/practice/stage-complete', {
      headers: { 'X-Session-Token': token },
      body: { stageId: 'stage-1', stars: 2, accuracy: 105, xpEarned: 50 },
    });
    assert.equal(badAccuracy.status, 400);

    const badXp = await requestJson(baseUrl, 'POST', '/api/practice/stage-complete', {
      headers: { 'X-Session-Token': token },
      body: { stageId: 'stage-1', stars: 2, accuracy: 80, xpEarned: -10 },
    });
    assert.equal(badXp.status, 400);

    const badDate = await requestJson(baseUrl, 'POST', '/api/practice/stage-complete', {
      headers: { 'X-Session-Token': token },
      body: { stageId: 'stage-1', stars: 2, accuracy: 80, xpEarned: 40, dateKey: '2026-02-31' },
    });
    assert.equal(badDate.status, 400);

    // First attempt on stage-1: 2 stars, 80%, 80 XP on 2026-12-01
    const first = await requestJson<{ progress: PersistedProgress }>(
      baseUrl,
      'POST',
      '/api/practice/stage-complete',
      {
        headers: { 'X-Session-Token': token },
        body: {
          stageId: 'stage-1',
          stars: 2,
          accuracy: 80,
          xpEarned: 80,
          dateKey: '2026-12-01',
        },
      },
    );
    assert.equal(first.status, 200);
    assert.equal(first.body.progress.xp, 80);
    assert.equal(first.body.progress.dailyXp, 80);
    assert.equal(first.body.progress.dailyXpGoal, 50);
    assert.equal(first.body.progress.dailyXpDate, '2026-12-01');
    assert.equal(first.body.progress.streakDays, 1);
    assert.equal(first.body.progress.longestStreak, 1);
    assert.equal(first.body.progress.lastActiveDate, '2026-12-01');
    assert.deepEqual(first.body.progress.activityDates, ['2026-12-01']);
    assert.equal(first.body.progress.completedStages['stage-1'].stars, 2);
    assert.equal(first.body.progress.completedStages['stage-1'].bestAccuracy, 80);
    assert.equal(first.body.progress.completedStages['stage-1'].bestXp, 80);
    assert.equal(first.body.progress.completedStages['stage-1'].attempts, 1);

    // Replay stage-1 same day with higher stars (3) & accuracy (100%)
    const replayBetter = await requestJson<{ progress: PersistedProgress }>(
      baseUrl,
      'POST',
      '/api/practice/stage-complete',
      {
        headers: { 'X-Session-Token': token },
        body: {
          stageId: 'stage-1',
          stars: 3,
          accuracy: 100,
          xpEarned: 90,
          dateKey: '2026-12-01',
        },
      },
    );
    assert.equal(replayBetter.status, 200);
    assert.equal(replayBetter.body.progress.xp, 170);
    assert.equal(replayBetter.body.progress.dailyXp, 170);
    assert.equal(replayBetter.body.progress.streakDays, 1);
    assert.equal(replayBetter.body.progress.completedStages['stage-1'].stars, 3);
    assert.equal(replayBetter.body.progress.completedStages['stage-1'].bestAccuracy, 100);
    assert.equal(replayBetter.body.progress.completedStages['stage-1'].bestXp, 90);
    assert.equal(replayBetter.body.progress.completedStages['stage-1'].attempts, 2);

    // Replay stage-1 next day with LOWER stars (1) -> best-of preserved, dailyXp rolls over, streak increments
    const replayLower = await requestJson<{ progress: PersistedProgress }>(
      baseUrl,
      'POST',
      '/api/practice/stage-complete',
      {
        headers: { 'X-Session-Token': token },
        body: {
          stageId: 'stage-1',
          stars: 1,
          accuracy: 60,
          xpEarned: 40,
          dateKey: '2026-12-02',
        },
      },
    );
    assert.equal(replayLower.status, 200);
    assert.equal(replayLower.body.progress.xp, 210);
    assert.equal(replayLower.body.progress.dailyXp, 40);
    assert.equal(replayLower.body.progress.dailyXpDate, '2026-12-02');
    assert.equal(replayLower.body.progress.streakDays, 2);
    assert.equal(replayLower.body.progress.longestStreak, 2);
    assert.deepEqual(replayLower.body.progress.activityDates, ['2026-12-01', '2026-12-02']);
    assert.equal(replayLower.body.progress.completedStages['stage-1'].stars, 3);
    assert.equal(replayLower.body.progress.completedStages['stage-1'].bestAccuracy, 100);
    assert.equal(replayLower.body.progress.completedStages['stage-1'].bestXp, 90);
    assert.equal(replayLower.body.progress.completedStages['stage-1'].attempts, 3);

    // Complete stages 2..6 to reach 6 unique stages and >= 500 XP
    let latest!: PersistedProgress;
    for (let i = 2; i <= 6; i += 1) {
      const res = await requestJson<{ progress: PersistedProgress }>(
        baseUrl,
        'POST',
        '/api/practice/stage-complete',
        {
          headers: { 'X-Session-Token': token },
          body: {
            stageId: `stage-${i}`,
            stars: 3,
            accuracy: 96,
            xpEarned: 70,
            dateKey: '2026-12-02',
          },
        },
      );
      assert.equal(res.status, 200);
      latest = res.body.progress;
    }

    assert.equal(Object.keys(latest.completedStages).length, 6);
    assert.equal(latest.xp, 560);
    assert.ok(latest.unlockedAchievementIds.includes('stage-champion'));
    assert.ok(latest.unlockedAchievementIds.includes('xp-500'));
  });

  it('auto-consumes streak freeze across a 2-day gap and supports buying streak freezes with XP', async () => {
    const token = 'freeze-session';

    // Fresh user has 0 XP and 1 freeze -> cannot buy freeze yet
    const failBuy = await requestJson<{ error: string }>(
      baseUrl,
      'POST',
      '/api/streak/buy-freeze',
      {
        headers: { 'X-Session-Token': token },
        body: {},
      },
    );
    assert.equal(failBuy.status, 400);
    assert.ok(typeof failBuy.body.error === 'string' && failBuy.body.error.includes('EXP'));

    // Day 1: 2026-12-01 (+60 XP) -> streak=1, freezes=1
    const d1 = await requestJson<{ progress: PersistedProgress }>(
      baseUrl,
      'POST',
      '/api/practice/stage-complete',
      {
        headers: { 'X-Session-Token': token },
        body: { stageId: 'stage-1', stars: 3, accuracy: 100, xpEarned: 60, dateKey: '2026-12-01' },
      },
    );
    assert.equal(d1.status, 200);
    assert.equal(d1.body.progress.streakDays, 1);
    assert.equal(d1.body.progress.streakFreezes, 1);

    // Day 2: 2026-12-02 (+60 XP -> total 120 XP) -> streak=2, freezes=1
    const d2 = await requestJson<{ progress: PersistedProgress }>(
      baseUrl,
      'POST',
      '/api/practice/stage-complete',
      {
        headers: { 'X-Session-Token': token },
        body: { stageId: 'stage-2', stars: 3, accuracy: 100, xpEarned: 60, dateKey: '2026-12-02' },
      },
    );
    assert.equal(d2.status, 200);
    assert.equal(d2.body.progress.streakDays, 2);
    assert.equal(d2.body.progress.xp, 120);

    // Skip 2026-12-03 (missed 1 day), active on 2026-12-04 (2-day gap) -> freeze auto-protects!
    const d4 = await requestJson<{ progress: PersistedProgress }>(
      baseUrl,
      'POST',
      '/api/practice/stage-complete',
      {
        headers: { 'X-Session-Token': token },
        body: { stageId: 'stage-3', stars: 2, accuracy: 85, xpEarned: 50, dateKey: '2026-12-04' },
      },
    );
    assert.equal(d4.status, 200);
    assert.equal(d4.body.progress.streakFreezes, 0);
    assert.equal(d4.body.progress.streakDays, 3);
    assert.equal(d4.body.progress.longestStreak, 3);
    assert.equal(d4.body.progress.xp, 170);

    // Buy a streak freeze now (costs 100 XP -> xp becomes 70, freezes becomes 1)
    const bought = await requestJson<{ progress: PersistedProgress }>(
      baseUrl,
      'POST',
      '/api/streak/buy-freeze',
      {
        headers: { 'X-Session-Token': token },
        body: {},
      },
    );
    assert.equal(bought.status, 200);
    assert.equal(bought.body.progress.xp, 70);
    assert.equal(bought.body.progress.streakFreezes, 1);

    // Skip 2 days (2026-12-05, 2026-12-06), return 2026-12-07 (3-day gap) -> resets streak to 1, longest stays 3
    const d7 = await requestJson<{ progress: PersistedProgress }>(
      baseUrl,
      'POST',
      '/api/practice/stage-complete',
      {
        headers: { 'X-Session-Token': token },
        body: { stageId: 'stage-4', stars: 3, accuracy: 95, xpEarned: 40, dateKey: '2026-12-07' },
      },
    );
    assert.equal(d7.status, 200);
    assert.equal(d7.body.progress.streakDays, 1);
    assert.equal(d7.body.progress.longestStreak, 3);
    assert.equal(d7.body.progress.streakFreezes, 1);
  });

  it('awards XP and updates calendar activity on quiz submit and lab run, and normalizes legacy docs', async () => {
    const token = 'xp-quiz-lab-session';

    // Quiz: 3/3 perfect => 3*5 + 10 bonus = 25 XP
    const quizRes = await requestJson<{ progress: PersistedProgress }>(
      baseUrl,
      'POST',
      '/api/quiz/submit',
      {
        headers: { 'X-Session-Token': token },
        body: {
          mode: 'daily',
          topic: 'GPIO & Điện áp',
          score: 3,
          total: 3,
          durationSeconds: 20,
          createdAt: '2026-12-08T08:00:00.000Z',
        },
      },
    );
    assert.equal(quizRes.status, 200);
    assert.equal(quizRes.body.progress.xp, 25);
    assert.equal(quizRes.body.progress.dailyXp, 25);
    assert.equal(quizRes.body.progress.lastActiveDate, '2026-12-08');
    assert.deepEqual(quizRes.body.progress.activityDates, ['2026-12-08']);

    // Lab run next day => +10 XP, streak increments to 2
    const labRes = await requestJson<{ progress: PersistedProgress }>(
      baseUrl,
      'POST',
      '/api/lab/run',
      {
        headers: { 'X-Session-Token': token },
        body: {
          projectId: 'lab-oled',
          projectTitle: 'Màn hình OLED SSD1306',
          pin: 'GPIO21',
          createdAt: '2026-12-09T09:00:00.000Z',
        },
      },
    );
    assert.equal(labRes.status, 200);
    assert.equal(labRes.body.progress.xp, 35);
    assert.equal(labRes.body.progress.dailyXp, 10);
    assert.equal(labRes.body.progress.streakDays, 2);
    assert.equal(labRes.body.progress.longestStreak, 2);
    assert.equal(labRes.body.progress.lastActiveDate, '2026-12-09');
    assert.deepEqual(labRes.body.progress.activityDates, ['2026-12-08', '2026-12-09']);

    // Backward compatibility: legacy document missing all new gamification fields
    const normalizedLegacy = normalizeProgress({
      completedLessonIds: ['lesson-1'],
      streakDays: 4,
      quizzesCompleted: 1,
    });
    assert.equal(normalizedLegacy.xp, 0);
    assert.equal(normalizedLegacy.dailyXp, 0);
    assert.equal(normalizedLegacy.dailyXpGoal, 50);
    assert.equal(normalizedLegacy.dailyXpDate, '');
    assert.equal(normalizedLegacy.longestStreak, 4);
    assert.equal(normalizedLegacy.streakFreezes, 1);
    assert.deepEqual(normalizedLegacy.activityDates, []);
    assert.deepEqual(normalizedLegacy.completedStages, {});
  });

  it('provides zero-config local AI without request apiKey and validates placeholder keys cleanly', async () => {
    // Placeholder validation unit checks
    assert.equal(sanitizeApiKey('MY_GEMINI_API_KEY'), '');
    assert.equal(sanitizeApiKey('YOUR_GEMINI_API_KEY'), '');
    assert.equal(sanitizeApiKey('<paste-your-key-here>'), '');
    assert.equal(sanitizeApiKey('short-key-123'), '');
    assert.equal(sanitizeApiKey('AIzaSyValidExampleKey123456'), 'AIzaSyValidExampleKey123456');

    const prevKey = process.env.GEMINI_API_KEY;
    try {
      // Placeholder in env must resolve to local-ai, not gemini
      process.env.GEMINI_API_KEY = 'MY_GEMINI_API_KEY';
      const placeholderStatus = getAiStatus();
      assert.equal(placeholderStatus.aiConfigured, false);
      assert.equal(placeholderStatus.aiMode, 'local-ai');

      const healthLocal = await requestJson<ServerHealth>(baseUrl, 'GET', '/api/health');
      assert.equal(healthLocal.status, 200);
      assert.equal(healthLocal.body.aiConfigured, false);
      assert.equal(healthLocal.body.aiMode, 'local-ai');
      assert.equal(healthLocal.body.aiLabel, 'Mèo AI Nội bộ');

      // Comprehensive local AI chat checks with NO apiKey in request
      const queries = [
        { q: 'Lỗi ledcSetup trong ESP32 Arduino Core 3.x sửa thế nào?', expect: 'ledcAttach' },
        { q: 'Mạch bị Brownout detector was triggered khi bật Wi-Fi', expect: 'Brownout' },
        { q: 'Cảm biến DHT22 đọc ra NaN', expect: '10kΩ' },
        { q: 'Màn hình OLED SSD1306 đen không sáng', expect: '0x3C' },
        { q: 'Chân GPIO12 bị lỗi boot Flash', expect: 'GPIO12' },
        { q: 'Chân GPIO27 dùng làm gì trên ESP32?', expect: 'GPIO27' },
        { q: 'Mẹo giữ Streak và dùng Khiên đóng băng trong ải Duolingo?', expect: '100 EXP' },
      ];

      for (const item of queries) {
        const res = await requestJson<{ reply: string; mode: string }>(
          baseUrl,
          'POST',
          '/api/ai/chat',
          {
            headers: { 'X-Session-Token': 'zero-config-ai-session' },
            body: { query: item.q },
          },
        );
        assert.equal(res.status, 200);
        assert.equal(res.body.mode, 'offline');
        assert.ok(
          res.body.reply.includes(item.expect),
          `Expected reply for "${item.q}" to include "${item.expect}", got: ${res.body.reply}`,
        );
        assert.equal(
          /api\s*key/i.test(res.body.reply),
          false,
          `Reply must never ask user for an API key: ${res.body.reply}`,
        );
      }

      // Explain code with legacy ledcSetup & ADC2 + WiFi without any apiKey
      const explainRes = await requestJson<{ explanation: string; mode: string }>(
        baseUrl,
        'POST',
        '/api/ai/explain-code',
        {
          body: {
            code: 'WiFi.begin("ssid","pass"); ledcSetup(0, 5000, 8); int v = analogRead(4);',
          },
        },
      );
      assert.equal(explainRes.status, 200);
      assert.equal(explainRes.body.mode, 'offline');
      assert.ok(explainRes.body.explanation.includes('ledcAttach'));
      assert.ok(explainRes.body.explanation.includes('ADC2'));
      assert.equal(/api\s*key/i.test(explainRes.body.explanation), false);

      // Quiz generation without apiKey
      const quizGenRes = await requestJson<{ questions: QuizQuestion[]; mode: string }>(
        baseUrl,
        'POST',
        '/api/ai/generate-quiz',
        { body: { topic: 'Strapping & Flash', count: 3 } },
      );
      assert.equal(quizGenRes.status, 200);
      assert.equal(quizGenRes.body.mode, 'offline');
      assert.equal(quizGenRes.body.questions.length, 3);

      // Valid env key reflects Gemini AI label on /api/health
      process.env.GEMINI_API_KEY = 'AIzaSyValidTestKeyForHealth12345';
      const healthGemini = await requestJson<ServerHealth>(baseUrl, 'GET', '/api/health');
      assert.equal(healthGemini.status, 200);
      assert.equal(healthGemini.body.aiConfigured, true);
      assert.equal(healthGemini.body.aiMode, 'gemini');
      assert.equal(healthGemini.body.aiLabel, 'Gemini AI');
    } finally {
      if (prevKey === undefined) {
        delete process.env.GEMINI_API_KEY;
      } else {
        process.env.GEMINI_API_KEY = prevKey;
      }
    }
  });
});
