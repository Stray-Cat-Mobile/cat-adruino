import assert from 'node:assert/strict';
import http from 'node:http';
import process from 'node:process';
import { after, before, describe, it } from 'node:test';
import { createApp, type AppInstance } from '../server.ts';
import { createStore } from './store.ts';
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
});
