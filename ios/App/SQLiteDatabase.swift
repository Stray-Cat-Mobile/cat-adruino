import Foundation
import SQLite3

struct APIResponse {
    let statusCode: Int
    let headers: [String: String]
    let body: Data

    static func json<T: Encodable>(_ value: T, statusCode: Int = 200) -> APIResponse {
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.sortedKeys]
        let data = (try? encoder.encode(value)) ?? Data("{}".utf8)
        return APIResponse(
            statusCode: statusCode,
            headers: [
                "Content-Type": "application/json; charset=utf-8",
                "Cache-Control": "no-store",
                "Access-Control-Allow-Origin": "*",
                "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
                "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Session-Token"
            ],
            body: data
        )
    }

    static func error(_ message: String, statusCode: Int = 400) -> APIResponse {
        json(["error": message], statusCode: statusCode)
    }
}

private func decodeFlexibleInt<K: CodingKey>(
    _ container: KeyedDecodingContainer<K>,
    forKey key: K
) -> Int? {
    if let intVal = try? container.decode(Int.self, forKey: key) {
        return intVal
    }
    if let doubleVal = try? container.decode(Double.self, forKey: key),
       doubleVal.isFinite,
       abs(doubleVal) <= 1_000_000_000 {
        return Int(doubleVal.rounded())
    }
    return nil
}

struct UserSettingsDTO: Codable {
    var displayName: String
    var learningGoal: String
    var onboardingCompleted: Bool
    var serverBaseUrl: String
    var customGeminiKey: String
    var geminiModel: String
    var syncEnabled: Bool

    enum CodingKeys: String, CodingKey {
        case displayName
        case learningGoal
        case onboardingCompleted
        case serverBaseUrl
        case customGeminiKey
        case geminiModel
        case syncEnabled
    }

    static var `default`: UserSettingsDTO {
        UserSettingsDTO(
            displayName: "Kỹ Sư Tập Sự",
            learningGoal: "basics",
            onboardingCompleted: false,
            serverBaseUrl: "",
            customGeminiKey: "",
            geminiModel: SQLiteDatabase.bundleGeminiModel(),
            syncEnabled: false
        )
    }

    init(
        displayName: String,
        learningGoal: String,
        onboardingCompleted: Bool,
        serverBaseUrl: String,
        customGeminiKey: String,
        geminiModel: String,
        syncEnabled: Bool
    ) {
        self.displayName = displayName
        self.learningGoal = learningGoal
        self.onboardingCompleted = onboardingCompleted
        self.serverBaseUrl = serverBaseUrl
        self.customGeminiKey = customGeminiKey
        self.geminiModel = geminiModel
        self.syncEnabled = syncEnabled
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        let def = UserSettingsDTO.default
        let decodedName = (try? c.decode(String.self, forKey: .displayName))?.trimmingCharacters(in: .whitespacesAndNewlines)
        self.displayName = (decodedName?.isEmpty == false) ? decodedName! : def.displayName
        let decodedGoal = try? c.decode(String.self, forKey: .learningGoal)
        self.learningGoal = (decodedGoal != nil && ["basics", "sensors", "iot"].contains(decodedGoal!)) ? decodedGoal! : def.learningGoal
        self.onboardingCompleted = (try? c.decode(Bool.self, forKey: .onboardingCompleted)) ?? def.onboardingCompleted
        self.serverBaseUrl = (try? c.decode(String.self, forKey: .serverBaseUrl)) ?? def.serverBaseUrl
        self.customGeminiKey = (try? c.decode(String.self, forKey: .customGeminiKey)) ?? def.customGeminiKey
        let decodedModel = (try? c.decode(String.self, forKey: .geminiModel))?.trimmingCharacters(in: .whitespacesAndNewlines)
        self.geminiModel = (decodedModel?.isEmpty == false) ? decodedModel! : def.geminiModel
        self.syncEnabled = (try? c.decode(Bool.self, forKey: .syncEnabled)) ?? def.syncEnabled
    }
}

struct QuizAttemptDTO: Codable {
    var id: String
    var mode: String
    var topic: String
    var score: Int
    var total: Int
    var durationSeconds: Int
    var createdAt: String
}

struct LabRunRecordDTO: Codable {
    var id: String
    var projectId: String
    var projectTitle: String
    var pin: String
    var createdAt: String
}

struct StageProgressRecordDTO: Codable {
    var stageId: String
    var stars: Int
    var bestAccuracy: Int
    var attempts: Int
    var bestXp: Int
    var completedAt: String

    enum CodingKeys: String, CodingKey {
        case stageId
        case stars
        case bestAccuracy
        case attempts
        case bestXp
        case completedAt
    }

    init(
        stageId: String,
        stars: Int,
        bestAccuracy: Int,
        attempts: Int,
        bestXp: Int,
        completedAt: String
    ) {
        self.stageId = stageId
        self.stars = min(3, max(1, stars))
        self.bestAccuracy = min(100, max(0, bestAccuracy))
        self.attempts = max(1, attempts)
        self.bestXp = max(0, bestXp)
        self.completedAt = completedAt
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        self.stageId = (try? c.decode(String.self, forKey: .stageId)) ?? ""
        self.stars = min(3, max(1, decodeFlexibleInt(c, forKey: .stars) ?? 1))
        self.bestAccuracy = min(100, max(0, decodeFlexibleInt(c, forKey: .bestAccuracy) ?? 0))
        self.attempts = max(1, decodeFlexibleInt(c, forKey: .attempts) ?? 1)
        self.bestXp = max(0, decodeFlexibleInt(c, forKey: .bestXp) ?? 0)
        self.completedAt = (try? c.decode(String.self, forKey: .completedAt)) ?? ""
    }
}

struct PersistedProgressDTO: Codable {
    var completedLessonIds: [String]
    var bookmarkedLessonIds: [String]
    var checkedWiresByLesson: [String: [String]]
    var passedCheckpointIds: [String]
    var streakDays: Int
    var longestStreak: Int
    var lastActiveDate: String
    var activityDates: [String]
    var streakFreezes: Int
    var xp: Int
    var dailyXp: Int
    var dailyXpGoal: Int
    var dailyXpDate: String
    var completedStages: [String: StageProgressRecordDTO]
    var quizzesCompleted: Int
    var quizHistory: [QuizAttemptDTO]
    var labRuns: [LabRunRecordDTO]
    var unlockedAchievementIds: [String]
    var settings: UserSettingsDTO
    var updatedAt: String

    enum CodingKeys: String, CodingKey {
        case completedLessonIds
        case bookmarkedLessonIds
        case checkedWiresByLesson
        case passedCheckpointIds
        case streakDays
        case longestStreak
        case lastActiveDate
        case activityDates
        case streakFreezes
        case xp
        case dailyXp
        case dailyXpGoal
        case dailyXpDate
        case completedStages
        case quizzesCompleted
        case quizHistory
        case labRuns
        case unlockedAchievementIds
        case settings
        case updatedAt
    }

    init(
        completedLessonIds: [String],
        bookmarkedLessonIds: [String],
        checkedWiresByLesson: [String: [String]],
        passedCheckpointIds: [String],
        streakDays: Int,
        longestStreak: Int,
        lastActiveDate: String,
        activityDates: [String],
        streakFreezes: Int,
        xp: Int,
        dailyXp: Int,
        dailyXpGoal: Int,
        dailyXpDate: String,
        completedStages: [String: StageProgressRecordDTO],
        quizzesCompleted: Int,
        quizHistory: [QuizAttemptDTO],
        labRuns: [LabRunRecordDTO],
        unlockedAchievementIds: [String],
        settings: UserSettingsDTO,
        updatedAt: String
    ) {
        self.completedLessonIds = completedLessonIds
        self.bookmarkedLessonIds = bookmarkedLessonIds
        self.checkedWiresByLesson = checkedWiresByLesson
        self.passedCheckpointIds = passedCheckpointIds
        let safeStreak = max(0, streakDays)
        self.streakDays = safeStreak
        self.longestStreak = max(safeStreak, longestStreak)
        self.lastActiveDate = lastActiveDate
        self.activityDates = activityDates
        self.streakFreezes = min(5, max(0, streakFreezes))
        self.xp = max(0, xp)
        self.dailyXp = max(0, dailyXp)
        self.dailyXpGoal = [50, 100, 150].contains(dailyXpGoal) ? dailyXpGoal : 50
        self.dailyXpDate = dailyXpDate
        self.completedStages = completedStages
        self.quizzesCompleted = max(0, quizzesCompleted)
        self.quizHistory = quizHistory
        self.labRuns = labRuns
        self.unlockedAchievementIds = unlockedAchievementIds
        self.settings = settings
        self.updatedAt = updatedAt
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        self.completedLessonIds = (try? c.decode([String].self, forKey: .completedLessonIds)) ?? []
        self.bookmarkedLessonIds = (try? c.decode([String].self, forKey: .bookmarkedLessonIds)) ?? []
        self.checkedWiresByLesson = (try? c.decode([String: [String]].self, forKey: .checkedWiresByLesson)) ?? [:]
        self.passedCheckpointIds = (try? c.decode([String].self, forKey: .passedCheckpointIds)) ?? []
        let decodedStreak = max(0, decodeFlexibleInt(c, forKey: .streakDays) ?? 0)
        self.streakDays = decodedStreak
        self.longestStreak = max(decodedStreak, decodeFlexibleInt(c, forKey: .longestStreak) ?? 0)
        self.lastActiveDate = (try? c.decode(String.self, forKey: .lastActiveDate)) ?? ""
        self.activityDates = (try? c.decode([String].self, forKey: .activityDates)) ?? []
        self.streakFreezes = min(5, max(0, decodeFlexibleInt(c, forKey: .streakFreezes) ?? 1))
        self.xp = max(0, decodeFlexibleInt(c, forKey: .xp) ?? 0)
        self.dailyXp = max(0, decodeFlexibleInt(c, forKey: .dailyXp) ?? 0)
        let rawGoal = decodeFlexibleInt(c, forKey: .dailyXpGoal) ?? 50
        self.dailyXpGoal = [50, 100, 150].contains(rawGoal) ? rawGoal : 50
        self.dailyXpDate = (try? c.decode(String.self, forKey: .dailyXpDate)) ?? ""
        self.completedStages = (try? c.decode([String: StageProgressRecordDTO].self, forKey: .completedStages)) ?? [:]
        self.quizzesCompleted = max(0, decodeFlexibleInt(c, forKey: .quizzesCompleted) ?? 0)
        self.quizHistory = (try? c.decode([QuizAttemptDTO].self, forKey: .quizHistory)) ?? []
        self.labRuns = (try? c.decode([LabRunRecordDTO].self, forKey: .labRuns)) ?? []
        self.unlockedAchievementIds = (try? c.decode([String].self, forKey: .unlockedAchievementIds)) ?? []
        self.settings = (try? c.decode(UserSettingsDTO.self, forKey: .settings)) ?? .default
        self.updatedAt = (try? c.decode(String.self, forKey: .updatedAt)) ?? ""
    }

    static func fresh(preservingSettings existing: UserSettingsDTO? = nil, updatedAt: String) -> PersistedProgressDTO {
        PersistedProgressDTO(
            completedLessonIds: [],
            bookmarkedLessonIds: [],
            checkedWiresByLesson: [:],
            passedCheckpointIds: [],
            streakDays: 0,
            longestStreak: 0,
            lastActiveDate: "",
            activityDates: [],
            streakFreezes: 1,
            xp: 0,
            dailyXp: 0,
            dailyXpGoal: 50,
            dailyXpDate: "",
            completedStages: [:],
            quizzesCompleted: 0,
            quizHistory: [],
            labRuns: [],
            unlockedAchievementIds: [],
            settings: existing ?? .default,
            updatedAt: updatedAt
        )
    }
}

struct ChatMessageDTO: Codable {
    var id: String
    var text: String
    var isUser: Bool
    var mode: String?
    var createdAt: String?
}

struct ServerHealthDTO: Codable {
    var ok: Bool
    var dbType: String
    var dbConnected: Bool
    var storage: String
    var aiConfigured: Bool
    var aiModel: String
    var aiLabel: String
    var aiMode: String
    var version: String
}

struct BootstrapResponseDTO: Codable {
    var sessionId: String
    var progress: PersistedProgressDTO
    var chatMessages: [ChatMessageDTO]
    var health: ServerHealthDTO
}

struct ProgressResponseDTO: Codable {
    var progress: PersistedProgressDTO
}

struct ChatResponseDTO: Codable {
    var reply: String
    var mode: String
    var messages: [ChatMessageDTO]
}

struct ClearChatResponseDTO: Codable {
    var ok: Bool
    var messages: [ChatMessageDTO]
}

struct QuizQuestionDTO: Codable {
    var id: String
    var topic: String
    var question: String
    var options: [String]
    var correctIndex: Int
    var explanation: String
}

struct QuizGenerateResponseDTO: Codable {
    var questions: [QuizQuestionDTO]
    var mode: String
}

struct ExplainCodeResponseDTO: Codable {
    var explanation: String
    var mode: String
}

final class SQLiteDatabase {
    static let shared = SQLiteDatabase()

    private static let streakFreezeCostXp = 100
    private static let maxStreakFreezes = 5
    private static let defaultStreakFreezes = 1
    private static let defaultDailyXpGoal = 50
    private static let maxActivityDates = 35

    private let dbQueue = DispatchQueue(label: "com.straycat.esp32lab.sqlite")
    private var db: OpaquePointer?
    private let sqliteTransient = unsafeBitCast(-1, to: sqlite3_destructor_type.self)

    private init() {
        dbQueue.sync {
            openAndMigrate()
        }
    }

    deinit {
        if let db = db {
            sqlite3_close(db)
        }
    }

    // MARK: - Public Request Router

    func handleRequest(
        method: String,
        path: String,
        headers: [String: String] = [:],
        body: Data? = nil,
        completion: @escaping (APIResponse) -> Void
    ) {
        let upperMethod = method.uppercased()
        if upperMethod == "OPTIONS" {
            completion(
                APIResponse(
                    statusCode: 204,
                    headers: [
                        "Access-Control-Allow-Origin": "*",
                        "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
                        "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Session-Token"
                    ],
                    body: Data()
                )
            )
            return
        }

        let parsed = parsePathAndQuery(path)
        let routePath = parsed.path
        let queryParams = parsed.query
        let sessionId = extractSessionId(headers: headers, query: queryParams)
        let jsonBody = decodeJSONDictionary(body)

        switch (upperMethod, routePath) {
        case ("GET", "/api/health"):
            dbQueue.async {
                let progress = self.loadOrCreateProgress(sessionId: sessionId)
                let health = self.buildHealth(settings: progress.settings)
                completion(.json(health))
            }

        case ("GET", "/api/bootstrap"):
            dbQueue.async {
                let progress = self.loadOrCreateProgress(sessionId: sessionId)
                let messages = self.loadChatMessages(sessionId: sessionId)
                let health = self.buildHealth(settings: progress.settings)
                completion(
                    .json(
                        BootstrapResponseDTO(
                            sessionId: sessionId,
                            progress: progress,
                            chatMessages: messages,
                            health: health
                        )
                    )
                )
            }

        case ("PUT", "/api/progress"), ("POST", "/api/progress"):
            dbQueue.async {
                var progress = self.loadOrCreateProgress(sessionId: sessionId)
                let patch = (jsonBody["progress"] as? [String: Any]) ?? jsonBody
                self.applyProgressPatch(patch, onto: &progress)
                self.normalizeProgress(&progress)
                progress.unlockedAchievementIds = self.computeAchievements(for: progress)
                progress.updatedAt = Self.isoNow()
                self.saveProgress(sessionId: sessionId, progress: progress)
                completion(.json(ProgressResponseDTO(progress: progress)))
            }

        case ("POST", "/api/progress/reset"):
            dbQueue.async {
                let current = self.loadOrCreateProgress(sessionId: sessionId)
                let resetAll = (jsonBody["resetAll"] as? Bool) == true
                let keepDisplayName = (jsonBody["keepDisplayName"] as? Bool) != false && !resetAll
                var nextSettings = resetAll ? UserSettingsDTO.default : current.settings
                if !keepDisplayName {
                    nextSettings.displayName = UserSettingsDTO.default.displayName
                }
                let fresh = PersistedProgressDTO.fresh(
                    preservingSettings: nextSettings,
                    updatedAt: Self.isoNow()
                )
                self.saveProgress(sessionId: sessionId, progress: fresh)
                completion(.json(ProgressResponseDTO(progress: fresh)))
            }

        case ("POST", "/api/quiz/submit"):
            dbQueue.async {
                var progress = self.loadOrCreateProgress(sessionId: sessionId)
                let total = max(Self.intValue(jsonBody["total"]) ?? 3, 1)
                let score = min(max(Self.intValue(jsonBody["score"]) ?? 0, 0), total)
                let rawMode = (jsonBody["mode"] as? String) ?? "daily"
                let mode = ["daily", "topic", "timed"].contains(rawMode) ? rawMode : "daily"
                let attempt = QuizAttemptDTO(
                    id: (jsonBody["id"] as? String) ?? "quiz-\(UUID().uuidString.prefix(8))",
                    mode: mode,
                    topic: (jsonBody["topic"] as? String) ?? "Tổng hợp ESP32",
                    score: score,
                    total: total,
                    durationSeconds: max(Self.intValue(jsonBody["durationSeconds"]) ?? 0, 0),
                    createdAt: (jsonBody["createdAt"] as? String) ?? Self.isoNow()
                )
                let perfectBonus = (attempt.score == attempt.total && attempt.total > 0) ? 10 : 0
                let xpEarned = attempt.score * 5 + perfectBonus
                let attemptDateKey = Self.sanitizeDateKey(String(attempt.createdAt.prefix(10)))
                Self.applyXpAndStreakReward(
                    onto: &progress,
                    xpDelta: xpEarned,
                    dateKeyInput: attemptDateKey.isEmpty ? nil : attemptDateKey
                )
                progress.quizHistory.insert(attempt, at: 0)
                if progress.quizHistory.count > 50 {
                    progress.quizHistory = Array(progress.quizHistory.prefix(50))
                }
                progress.quizzesCompleted += 1
                self.normalizeProgress(&progress)
                progress.unlockedAchievementIds = self.computeAchievements(for: progress)
                progress.updatedAt = Self.isoNow()
                self.saveProgress(sessionId: sessionId, progress: progress)
                completion(.json(ProgressResponseDTO(progress: progress)))
            }

        case ("POST", "/api/lab/run"):
            dbQueue.async {
                var progress = self.loadOrCreateProgress(sessionId: sessionId)
                let run = LabRunRecordDTO(
                    id: (jsonBody["id"] as? String) ?? "lab-\(UUID().uuidString.prefix(8))",
                    projectId: (jsonBody["projectId"] as? String) ?? "lab-custom",
                    projectTitle: (jsonBody["projectTitle"] as? String) ?? "ESP32 Lab",
                    pin: (jsonBody["pin"] as? String) ?? "GPIO2",
                    createdAt: (jsonBody["createdAt"] as? String) ?? Self.isoNow()
                )
                let runDateKey = Self.sanitizeDateKey(String(run.createdAt.prefix(10)))
                Self.applyXpAndStreakReward(
                    onto: &progress,
                    xpDelta: 10,
                    dateKeyInput: runDateKey.isEmpty ? nil : runDateKey
                )
                progress.labRuns.insert(run, at: 0)
                if progress.labRuns.count > 50 {
                    progress.labRuns = Array(progress.labRuns.prefix(50))
                }
                self.normalizeProgress(&progress)
                progress.unlockedAchievementIds = self.computeAchievements(for: progress)
                progress.updatedAt = Self.isoNow()
                self.saveProgress(sessionId: sessionId, progress: progress)
                completion(.json(ProgressResponseDTO(progress: progress)))
            }

        case ("POST", "/api/practice/stage-complete"):
            dbQueue.async {
                let stageId = ((jsonBody["stageId"] as? String) ?? "")
                    .trimmingCharacters(in: .whitespacesAndNewlines)
                guard !stageId.isEmpty else {
                    completion(.error("stageId là bắt buộc", statusCode: 400))
                    return
                }
                guard let rawStars = Self.strictIntValue(jsonBody["stars"]),
                      (1...3).contains(rawStars) else {
                    completion(.error("stars phải là số nguyên từ 1 đến 3", statusCode: 400))
                    return
                }
                guard let rawAccuracy = Self.numberValue(jsonBody["accuracy"]),
                      rawAccuracy >= 0, rawAccuracy <= 100 else {
                    completion(.error("accuracy phải nằm trong khoảng 0 đến 100", statusCode: 400))
                    return
                }
                guard let rawXpEarned = Self.numberValue(jsonBody["xpEarned"]),
                      rawXpEarned >= 0 else {
                    completion(.error("xpEarned phải là số không âm", statusCode: 400))
                    return
                }

                var validatedDateKey: String? = nil
                if let rawDateObj = jsonBody["dateKey"], !(rawDateObj is NSNull) {
                    if let rawDateStr = rawDateObj as? String {
                        let trimmedKey = rawDateStr.trimmingCharacters(in: .whitespacesAndNewlines)
                        if !trimmedKey.isEmpty {
                            guard Self.parseDateKeyToUtcDate(trimmedKey) != nil else {
                                completion(.error("dateKey phải có định dạng YYYY-MM-DD hợp lệ", statusCode: 400))
                                return
                            }
                            validatedDateKey = trimmedKey
                        }
                    } else {
                        completion(.error("dateKey phải có định dạng YYYY-MM-DD hợp lệ", statusCode: 400))
                        return
                    }
                }

                let accuracy = min(100, max(0, Int(rawAccuracy.rounded())))
                let xpEarned = max(0, Int(min(rawXpEarned, 1_000_000_000.0).rounded(.down)))
                let nowIso = Self.isoNow()

                var progress = self.loadOrCreateProgress(sessionId: sessionId)
                if let prev = progress.completedStages[stageId] {
                    progress.completedStages[stageId] = StageProgressRecordDTO(
                        stageId: stageId,
                        stars: max(prev.stars, rawStars),
                        bestAccuracy: max(prev.bestAccuracy, accuracy),
                        attempts: prev.attempts + 1,
                        bestXp: max(prev.bestXp, xpEarned),
                        completedAt: nowIso
                    )
                } else {
                    progress.completedStages[stageId] = StageProgressRecordDTO(
                        stageId: stageId,
                        stars: rawStars,
                        bestAccuracy: accuracy,
                        attempts: 1,
                        bestXp: xpEarned,
                        completedAt: nowIso
                    )
                }

                Self.applyXpAndStreakReward(
                    onto: &progress,
                    xpDelta: xpEarned,
                    dateKeyInput: validatedDateKey
                )
                self.normalizeProgress(&progress)
                progress.unlockedAchievementIds = self.computeAchievements(for: progress)
                progress.updatedAt = nowIso
                self.saveProgress(sessionId: sessionId, progress: progress)
                completion(.json(ProgressResponseDTO(progress: progress)))
            }

        case ("POST", "/api/streak/buy-freeze"):
            dbQueue.async {
                var progress = self.loadOrCreateProgress(sessionId: sessionId)
                if progress.streakFreezes >= Self.maxStreakFreezes {
                    completion(
                        .error(
                            "Bạn đã sở hữu tối đa \(Self.maxStreakFreezes) Khiên đóng băng Streak!",
                            statusCode: 400
                        )
                    )
                    return
                }
                if progress.xp < Self.streakFreezeCostXp {
                    completion(
                        .error(
                            "Không đủ EXP! Cần \(Self.streakFreezeCostXp) EXP để mua Khiên đóng băng Streak (hiện có \(progress.xp) EXP).",
                            statusCode: 400
                        )
                    )
                    return
                }
                progress.xp -= Self.streakFreezeCostXp
                progress.streakFreezes += 1
                self.normalizeProgress(&progress)
                progress.unlockedAchievementIds = self.computeAchievements(for: progress)
                progress.updatedAt = Self.isoNow()
                self.saveProgress(sessionId: sessionId, progress: progress)
                completion(.json(ProgressResponseDTO(progress: progress)))
            }

        case ("POST", "/api/ai/chat"):
            handleAIChat(sessionId: sessionId, body: jsonBody, completion: completion)

        case ("DELETE", "/api/ai/chat"):
            dbQueue.async {
                self.clearChatMessages(sessionId: sessionId)
                completion(.json(ClearChatResponseDTO(ok: true, messages: [])))
            }

        case ("POST", "/api/ai/generate-quiz"):
            handleGenerateQuiz(sessionId: sessionId, body: jsonBody, completion: completion)

        case ("POST", "/api/ai/explain-code"):
            handleExplainCode(sessionId: sessionId, body: jsonBody, completion: completion)

        default:
            completion(.error("Endpoint not found: \(upperMethod) \(routePath)", statusCode: 404))
        }
    }

    // MARK: - SQLite Lifecycle

    private func openAndMigrate() {
        let fm = FileManager.default
        let appSupport = fm.urls(for: .applicationSupportDirectory, in: .userDomainMask).first
            ?? fm.temporaryDirectory
        let folder = appSupport.appendingPathComponent("ESP32Lab", isDirectory: true)
        try? fm.createDirectory(at: folder, withIntermediateDirectories: true)
        let dbURL = folder.appendingPathComponent("esp32lab.sqlite")

        let flags = SQLITE_OPEN_READWRITE | SQLITE_OPEN_CREATE | SQLITE_OPEN_FULLMUTEX
        guard sqlite3_open_v2(dbURL.path, &db, flags, nil) == SQLITE_OK else {
            return
        }

        executeSQL("PRAGMA journal_mode = WAL;")
        executeSQL("""
        CREATE TABLE IF NOT EXISTS user_progress (
            session_id TEXT PRIMARY KEY,
            payload_json TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );
        """)
        executeSQL("""
        CREATE TABLE IF NOT EXISTS chat_history (
            seq INTEGER PRIMARY KEY AUTOINCREMENT,
            msg_id TEXT NOT NULL,
            session_id TEXT NOT NULL,
            text TEXT NOT NULL,
            is_user INTEGER NOT NULL,
            mode TEXT,
            created_at TEXT NOT NULL
        );
        """)
        executeSQL("CREATE INDEX IF NOT EXISTS idx_chat_session_seq ON chat_history (session_id, seq);")
    }

    @discardableResult
    private func executeSQL(_ sql: String) -> Bool {
        guard let db = db else { return false }
        return sqlite3_exec(db, sql, nil, nil, nil) == SQLITE_OK
    }

    // MARK: - Progress Persistence

    private func loadOrCreateProgress(sessionId: String) -> PersistedProgressDTO {
        if let existing = fetchProgress(sessionId: sessionId) {
            return existing
        }
        let fresh = PersistedProgressDTO.fresh(updatedAt: Self.isoNow())
        saveProgress(sessionId: sessionId, progress: fresh)
        return fresh
    }

    private func fetchProgress(sessionId: String) -> PersistedProgressDTO? {
        guard let db = db else { return nil }
        let sql = "SELECT payload_json FROM user_progress WHERE session_id = ? LIMIT 1;"
        var stmt: OpaquePointer?
        guard sqlite3_prepare_v2(db, sql, -1, &stmt, nil) == SQLITE_OK else {
            return nil
        }
        defer { sqlite3_finalize(stmt) }

        sqlite3_bind_text(stmt, 1, sessionId, -1, sqliteTransient)
        guard sqlite3_step(stmt) == SQLITE_ROW,
              let cStr = sqlite3_column_text(stmt, 0) else {
            return nil
        }
        let jsonString = String(cString: cStr)
        guard let data = jsonString.data(using: .utf8),
              var decoded = try? JSONDecoder().decode(PersistedProgressDTO.self, from: data) else {
            return nil
        }
        normalizeProgress(&decoded)
        decoded.unlockedAchievementIds = computeAchievements(for: decoded)
        return decoded
    }

    private func saveProgress(sessionId: String, progress: PersistedProgressDTO) {
        guard let db = db,
              let data = try? JSONEncoder().encode(progress),
              let jsonString = String(data: data, encoding: .utf8) else {
            return
        }
        let sql = """
        INSERT INTO user_progress (session_id, payload_json, updated_at)
        VALUES (?, ?, ?)
        ON CONFLICT(session_id) DO UPDATE SET
            payload_json = excluded.payload_json,
            updated_at = excluded.updated_at;
        """
        var stmt: OpaquePointer?
        guard sqlite3_prepare_v2(db, sql, -1, &stmt, nil) == SQLITE_OK else {
            return
        }
        defer { sqlite3_finalize(stmt) }

        sqlite3_bind_text(stmt, 1, sessionId, -1, sqliteTransient)
        sqlite3_bind_text(stmt, 2, jsonString, -1, sqliteTransient)
        sqlite3_bind_text(stmt, 3, progress.updatedAt, -1, sqliteTransient)
        sqlite3_step(stmt)
    }

    private func normalizeProgress(_ progress: inout PersistedProgressDTO) {
        progress.streakDays = max(0, progress.streakDays)
        progress.longestStreak = max(progress.longestStreak, progress.streakDays)
        progress.streakFreezes = min(Self.maxStreakFreezes, max(0, progress.streakFreezes))
        progress.xp = max(0, progress.xp)
        progress.dailyXp = max(0, progress.dailyXp)
        if ![50, 100, 150].contains(progress.dailyXpGoal) {
            progress.dailyXpGoal = Self.defaultDailyXpGoal
        }
        progress.dailyXpDate = Self.sanitizeDateKey(progress.dailyXpDate)
        progress.activityDates = Self.sanitizeActivityDates(progress.activityDates)
        progress.lastActiveDate = Self.sanitizeDateKey(progress.lastActiveDate)

        // Backward compatibility for legacy stored rows missing lastActiveDate/activityDates
        if progress.lastActiveDate.isEmpty {
            if let latestActivity = progress.activityDates.last {
                progress.lastActiveDate = latestActivity
            } else if progress.streakDays > 0, let firstQuiz = progress.quizHistory.first {
                let inferred = Self.sanitizeDateKey(String(firstQuiz.createdAt.prefix(10)))
                if !inferred.isEmpty {
                    progress.lastActiveDate = inferred
                    progress.activityDates = Self.sanitizeActivityDates(progress.activityDates, extraDateKey: inferred)
                }
            }
        }

        var cleanedStages: [String: StageProgressRecordDTO] = [:]
        for (key, rec) in progress.completedStages {
            let cleanId = rec.stageId.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
                ? key.trimmingCharacters(in: .whitespacesAndNewlines)
                : rec.stageId.trimmingCharacters(in: .whitespacesAndNewlines)
            guard !cleanId.isEmpty else { continue }
            cleanedStages[cleanId] = StageProgressRecordDTO(
                stageId: cleanId,
                stars: rec.stars,
                bestAccuracy: rec.bestAccuracy,
                attempts: rec.attempts,
                bestXp: rec.bestXp,
                completedAt: rec.completedAt.isEmpty ? Self.isoNow() : rec.completedAt
            )
        }
        progress.completedStages = cleanedStages

        if progress.updatedAt.isEmpty {
            progress.updatedAt = Self.isoNow()
        }
    }

    private func applyProgressPatch(_ patch: [String: Any], onto progress: inout PersistedProgressDTO) {
        if let completed = patch["completedLessonIds"] as? [String] {
            progress.completedLessonIds = Array(NSOrderedSet(array: completed)) as? [String] ?? completed
        }
        if let bookmarked = patch["bookmarkedLessonIds"] as? [String] {
            progress.bookmarkedLessonIds = Array(NSOrderedSet(array: bookmarked)) as? [String] ?? bookmarked
        }
        if let wires = patch["checkedWiresByLesson"] as? [String: [String]] {
            for (lessonId, checked) in wires {
                let cleanKey = lessonId.trimmingCharacters(in: .whitespacesAndNewlines)
                if !cleanKey.isEmpty {
                    progress.checkedWiresByLesson[cleanKey] = Array(NSOrderedSet(array: checked)) as? [String] ?? checked
                }
            }
        }
        if let checkpoints = patch["passedCheckpointIds"] as? [String] {
            progress.passedCheckpointIds = Array(NSOrderedSet(array: checkpoints)) as? [String] ?? checkpoints
        }
        if let streak = Self.intValue(patch["streakDays"]) {
            progress.streakDays = max(0, streak)
        }
        if let longest = Self.intValue(patch["longestStreak"]) {
            progress.longestStreak = max(progress.streakDays, max(0, longest))
        } else {
            progress.longestStreak = max(progress.longestStreak, progress.streakDays)
        }
        if let lastActive = patch["lastActiveDate"] as? String {
            let trimmed = lastActive.trimmingCharacters(in: .whitespacesAndNewlines)
            if trimmed.isEmpty {
                progress.lastActiveDate = ""
            } else {
                let valid = Self.sanitizeDateKey(trimmed)
                if !valid.isEmpty {
                    progress.lastActiveDate = valid
                }
            }
        }
        if let activityDates = patch["activityDates"] as? [String] {
            progress.activityDates = Self.sanitizeActivityDates(activityDates)
        }
        if let freezes = Self.intValue(patch["streakFreezes"]) {
            progress.streakFreezes = min(Self.maxStreakFreezes, max(0, freezes))
        }
        if let xp = Self.intValue(patch["xp"]) {
            progress.xp = max(0, xp)
        }
        if let dailyXp = Self.intValue(patch["dailyXp"]) {
            progress.dailyXp = max(0, dailyXp)
        }
        if let goal = Self.intValue(patch["dailyXpGoal"]), [50, 100, 150].contains(goal) {
            progress.dailyXpGoal = goal
        }
        if let dailyXpDate = patch["dailyXpDate"] as? String {
            let trimmed = dailyXpDate.trimmingCharacters(in: .whitespacesAndNewlines)
            if trimmed.isEmpty {
                progress.dailyXpDate = ""
            } else {
                let valid = Self.sanitizeDateKey(trimmed)
                if !valid.isEmpty {
                    progress.dailyXpDate = valid
                }
            }
        }
        if let rawStages = patch["completedStages"] as? [String: Any] {
            for (rawKey, rawVal) in rawStages {
                guard let dict = rawVal as? [String: Any] else { continue }
                let candidateId = ((dict["stageId"] as? String) ?? rawKey)
                    .trimmingCharacters(in: .whitespacesAndNewlines)
                guard !candidateId.isEmpty else { continue }
                let stars = min(3, max(1, Self.intValue(dict["stars"]) ?? 1))
                let bestAccuracy = min(100, max(0, Self.intValue(dict["bestAccuracy"]) ?? 0))
                let attempts = max(1, Self.intValue(dict["attempts"]) ?? 1)
                let bestXp = max(0, Self.intValue(dict["bestXp"]) ?? 0)
                let rawCompletedAt = (dict["completedAt"] as? String)?.trimmingCharacters(in: .whitespacesAndNewlines)
                let completedAt = (rawCompletedAt?.isEmpty == false) ? rawCompletedAt! : Self.isoNow()

                let incoming = StageProgressRecordDTO(
                    stageId: candidateId,
                    stars: stars,
                    bestAccuracy: bestAccuracy,
                    attempts: attempts,
                    bestXp: bestXp,
                    completedAt: completedAt
                )
                if let prev = progress.completedStages[candidateId] {
                    let chosenCompletedAt = incoming.completedAt >= prev.completedAt ? incoming.completedAt : prev.completedAt
                    progress.completedStages[candidateId] = StageProgressRecordDTO(
                        stageId: candidateId,
                        stars: max(prev.stars, incoming.stars),
                        bestAccuracy: max(prev.bestAccuracy, incoming.bestAccuracy),
                        attempts: max(prev.attempts, incoming.attempts),
                        bestXp: max(prev.bestXp, incoming.bestXp),
                        completedAt: chosenCompletedAt
                    )
                } else {
                    progress.completedStages[candidateId] = incoming
                }
            }
        }
        if let quizzes = Self.intValue(patch["quizzesCompleted"]) {
            progress.quizzesCompleted = max(0, quizzes)
        }
        if let rawQuizHistory = patch["quizHistory"],
           JSONSerialization.isValidJSONObject(rawQuizHistory),
           let data = try? JSONSerialization.data(withJSONObject: rawQuizHistory),
           let decoded = try? JSONDecoder().decode([QuizAttemptDTO].self, from: data) {
            progress.quizHistory = Array(decoded.prefix(50))
        }
        if let rawLabRuns = patch["labRuns"],
           JSONSerialization.isValidJSONObject(rawLabRuns),
           let data = try? JSONSerialization.data(withJSONObject: rawLabRuns),
           let decoded = try? JSONDecoder().decode([LabRunRecordDTO].self, from: data) {
            progress.labRuns = Array(decoded.prefix(50))
        }
        if let settingsPatch = patch["settings"] as? [String: Any] {
            if let displayName = settingsPatch["displayName"] as? String {
                progress.settings.displayName = displayName
            }
            if let goal = settingsPatch["learningGoal"] as? String,
               ["basics", "sensors", "iot"].contains(goal) {
                progress.settings.learningGoal = goal
            }
            if let onboarded = settingsPatch["onboardingCompleted"] as? Bool {
                progress.settings.onboardingCompleted = onboarded
            }
            if let baseUrl = settingsPatch["serverBaseUrl"] as? String {
                progress.settings.serverBaseUrl = baseUrl.trimmingCharacters(in: .whitespacesAndNewlines)
            }
            if let apiKey = settingsPatch["customGeminiKey"] as? String {
                progress.settings.customGeminiKey = apiKey.trimmingCharacters(in: .whitespacesAndNewlines)
            }
            if let model = settingsPatch["geminiModel"] as? String,
               !model.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                progress.settings.geminiModel = model.trimmingCharacters(in: .whitespacesAndNewlines)
            }
            if let syncEnabled = settingsPatch["syncEnabled"] as? Bool {
                progress.settings.syncEnabled = syncEnabled
            }
        }
    }

    private func computeAchievements(for progress: PersistedProgressDTO) -> [String] {
        var unlocked: [String] = []
        let completedSet = Set(progress.completedLessonIds)
        let completedStagesCount = progress.completedStages.count

        if !completedSet.isEmpty
            || !progress.labRuns.isEmpty
            || !progress.passedCheckpointIds.isEmpty
            || completedStagesCount >= 1 {
            unlocked.append("first-spark")
        }
        if completedSet.count >= 4 || Set(["lesson-1", "lesson-2", "lesson-3"]).isSubset(of: completedSet) {
            unlocked.append("gpio-master")
        }
        if completedSet.contains("lesson-5")
            || (completedSet.contains("lesson-4") && completedSet.contains("lesson-5"))
            || progress.labRuns.contains(where: { $0.projectId == "lab-dht22" || $0.projectId == "lab-adc-pot" })
            || progress.labRuns.count >= 2 {
            unlocked.append("sensor-builder")
        }
        let hasAceQuiz = progress.quizHistory.contains { attempt in
            attempt.total > 0 && Double(attempt.score) / Double(attempt.total) >= 0.8
        }
        if progress.quizzesCompleted >= 3 || progress.quizHistory.count >= 3 || hasAceQuiz {
            unlocked.append("quiz-ace")
        }
        let hasIotLesson = completedSet.contains { ["lesson-9", "lesson-10", "lesson-12"].contains($0) }
        let hasIotLab = progress.labRuns.contains { $0.projectId == "lab-mqtt" || $0.projectId == "lab-webserver" }
        if hasIotLesson || hasIotLab || completedSet.count >= 9 {
            unlocked.append("iot-explorer")
        }
        if max(progress.streakDays, progress.longestStreak) >= 7 {
            unlocked.append("streak-7")
        }
        if completedStagesCount >= 6 {
            unlocked.append("stage-champion")
        }
        if progress.xp >= 500 {
            unlocked.append("xp-500")
        }

        return unlocked
    }

    // MARK: - Calendar Streak & XP Engine

    private static func localTodayDateKey(date: Date = Date()) -> String {
        let comps = Calendar.current.dateComponents([.year, .month, .day], from: date)
        let y = comps.year ?? 2026
        let m = comps.month ?? 1
        let d = comps.day ?? 1
        return String(format: "%04d-%02d-%02d", y, m, d)
    }

    private static func parseDateKeyToUtcDate(_ raw: String?) -> Date? {
        guard let trimmed = raw?.trimmingCharacters(in: .whitespacesAndNewlines),
              trimmed.count == 10 else {
            return nil
        }
        let parts = trimmed.split(separator: "-", omittingEmptySubsequences: false)
        guard parts.count == 3,
              parts[0].count == 4, parts[1].count == 2, parts[2].count == 2,
              let year = Int(parts[0]),
              let month = Int(parts[1]),
              let day = Int(parts[2]),
              (1...12).contains(month),
              (1...31).contains(day) else {
            return nil
        }
        var calendar = Calendar(identifier: .gregorian)
        guard let utc = TimeZone(secondsFromGMT: 0) else { return nil }
        calendar.timeZone = utc
        var comps = DateComponents()
        comps.year = year
        comps.month = month
        comps.day = day
        comps.hour = 0
        comps.minute = 0
        comps.second = 0
        guard let date = calendar.date(from: comps) else {
            return nil
        }
        let verified = calendar.dateComponents([.year, .month, .day], from: date)
        guard verified.year == year, verified.month == month, verified.day == day else {
            return nil
        }
        return date
    }

    private static func sanitizeDateKey(_ raw: String?) -> String {
        guard let trimmed = raw?.trimmingCharacters(in: .whitespacesAndNewlines),
              parseDateKeyToUtcDate(trimmed) != nil else {
            return ""
        }
        return trimmed
    }

    private static func sanitizeActivityDates(_ dates: [String], extraDateKey: String? = nil) -> [String] {
        var unique = Set<String>()
        for raw in dates {
            let valid = sanitizeDateKey(raw)
            if !valid.isEmpty {
                unique.insert(valid)
            }
        }
        if let extra = extraDateKey {
            let validExtra = sanitizeDateKey(extra)
            if !validExtra.isEmpty {
                unique.insert(validExtra)
            }
        }
        let sorted = unique.sorted()
        if sorted.count > maxActivityDates {
            return Array(sorted.suffix(maxActivityDates))
        }
        return sorted
    }

    private static func applyXpAndStreakReward(
        onto progress: inout PersistedProgressDTO,
        xpDelta: Int,
        dateKeyInput: String? = nil
    ) {
        let safeXpDelta = max(0, xpDelta)
        let candidateKey = sanitizeDateKey(dateKeyInput)
        let dateKey = candidateKey.isEmpty ? localTodayDateKey() : candidateKey
        guard let todayDate = parseDateKeyToUtcDate(dateKey) else { return }

        if let lastDate = parseDateKeyToUtcDate(progress.lastActiveDate) {
            let diffDays = Int((todayDate.timeIntervalSince(lastDate) / 86_400.0).rounded())
            if diffDays <= 0 {
                progress.streakDays = max(progress.streakDays, 1)
                if diffDays == 0 {
                    progress.lastActiveDate = dateKey
                }
            } else if diffDays == 1 {
                progress.streakDays = progress.streakDays + 1
                progress.lastActiveDate = dateKey
            } else if diffDays == 2 && progress.streakFreezes > 0 {
                progress.streakFreezes -= 1
                progress.streakDays = progress.streakDays + 1
                progress.lastActiveDate = dateKey
            } else {
                progress.streakDays = 1
                progress.lastActiveDate = dateKey
            }
        } else {
            progress.streakDays = 1
            progress.lastActiveDate = dateKey
        }

        progress.longestStreak = max(progress.longestStreak, progress.streakDays)
        progress.activityDates = sanitizeActivityDates(progress.activityDates, extraDateKey: dateKey)

        progress.xp = max(0, progress.xp) + safeXpDelta
        if progress.dailyXpDate.isEmpty || dateKey > progress.dailyXpDate {
            progress.dailyXp = safeXpDelta
            progress.dailyXpDate = dateKey
        } else if dateKey == progress.dailyXpDate {
            progress.dailyXp = max(0, progress.dailyXp) + safeXpDelta
        }
    }

    // MARK: - Chat History Persistence

    private func loadChatMessages(sessionId: String) -> [ChatMessageDTO] {
        guard let db = db else { return [] }
        let sql = """
        SELECT msg_id, text, is_user, mode, created_at
        FROM chat_history
        WHERE session_id = ?
        ORDER BY seq ASC
        LIMIT 100;
        """
        var stmt: OpaquePointer?
        guard sqlite3_prepare_v2(db, sql, -1, &stmt, nil) == SQLITE_OK else {
            return []
        }
        defer { sqlite3_finalize(stmt) }

        sqlite3_bind_text(stmt, 1, sessionId, -1, sqliteTransient)
        var results: [ChatMessageDTO] = []
        while sqlite3_step(stmt) == SQLITE_ROW {
            let msgId = sqlite3_column_text(stmt, 0).map { String(cString: $0) } ?? UUID().uuidString
            let text = sqlite3_column_text(stmt, 1).map { String(cString: $0) } ?? ""
            let isUser = sqlite3_column_int(stmt, 2) == 1
            let mode = sqlite3_column_text(stmt, 3).map { String(cString: $0) }
            let createdAt = sqlite3_column_text(stmt, 4).map { String(cString: $0) }
            results.append(
                ChatMessageDTO(
                    id: msgId,
                    text: text,
                    isUser: isUser,
                    mode: mode,
                    createdAt: createdAt
                )
            )
        }
        return results
    }

    private func appendChatMessage(sessionId: String, message: ChatMessageDTO) {
        guard let db = db else { return }
        let sql = """
        INSERT INTO chat_history (msg_id, session_id, text, is_user, mode, created_at)
        VALUES (?, ?, ?, ?, ?, ?);
        """
        var stmt: OpaquePointer?
        guard sqlite3_prepare_v2(db, sql, -1, &stmt, nil) == SQLITE_OK else {
            return
        }
        defer { sqlite3_finalize(stmt) }

        sqlite3_bind_text(stmt, 1, message.id, -1, sqliteTransient)
        sqlite3_bind_text(stmt, 2, sessionId, -1, sqliteTransient)
        sqlite3_bind_text(stmt, 3, message.text, -1, sqliteTransient)
        sqlite3_bind_int(stmt, 4, message.isUser ? 1 : 0)
        if let mode = message.mode {
            sqlite3_bind_text(stmt, 5, mode, -1, sqliteTransient)
        } else {
            sqlite3_bind_null(stmt, 5)
        }
        sqlite3_bind_text(stmt, 6, message.createdAt ?? Self.isoNow(), -1, sqliteTransient)
        sqlite3_step(stmt)
    }

    private func clearChatMessages(sessionId: String) {
        guard let db = db else { return }
        let sql = "DELETE FROM chat_history WHERE session_id = ?;"
        var stmt: OpaquePointer?
        guard sqlite3_prepare_v2(db, sql, -1, &stmt, nil) == SQLITE_OK else {
            return
        }
        defer { sqlite3_finalize(stmt) }
        sqlite3_bind_text(stmt, 1, sessionId, -1, sqliteTransient)
        sqlite3_step(stmt)
    }

    // MARK: - AI Handlers (Gemini REST + Built-in Mèo AI Nội bộ)

    private func handleAIChat(
        sessionId: String,
        body: [String: Any],
        completion: @escaping (APIResponse) -> Void
    ) {
        let query = ((body["query"] as? String)
            ?? (body["message"] as? String)
            ?? (body["prompt"] as? String)
            ?? "").trimmingCharacters(in: .whitespacesAndNewlines)

        guard !query.isEmpty else {
            completion(.error("Vui lòng nhập câu hỏi cho Mèo Kỹ Sư.", statusCode: 400))
            return
        }

        let route = (body["route"] as? String) ?? "roadmap"
        let lessonTitle = body["lessonTitle"] as? String
        let selectedPin = body["selectedPin"] as? String
        let apiKeyOverride = body["apiKey"] as? String
        let modelOverride = body["model"] as? String
        let incomingHistory = body["history"] as? [[String: Any]]

        dbQueue.async {
            let progress = self.loadOrCreateProgress(sessionId: sessionId)
            let existingStoredHistory = self.loadChatMessages(sessionId: sessionId)
            let userMsg = ChatMessageDTO(
                id: "u-\(UUID().uuidString.prefix(8))",
                text: query,
                isUser: true,
                mode: nil,
                createdAt: Self.isoNow()
            )
            self.appendChatMessage(sessionId: sessionId, message: userMsg)
            let history = self.loadChatMessages(sessionId: sessionId)

            let effectiveKey = Self.resolveEffectiveApiKey(overrideKey: apiKeyOverride, settings: progress.settings)
            let effectiveModel = Self.resolveEffectiveModel(overrideModel: modelOverride, settings: progress.settings)

            let finishWithReply: (String, String) -> Void = { replyText, mode in
                self.dbQueue.async {
                    let assistantMsg = ChatMessageDTO(
                        id: "a-\(UUID().uuidString.prefix(8))",
                        text: replyText,
                        isUser: false,
                        mode: mode,
                        createdAt: Self.isoNow()
                    )
                    self.appendChatMessage(sessionId: sessionId, message: assistantMsg)
                    let updatedMessages = self.loadChatMessages(sessionId: sessionId)
                    completion(.json(ChatResponseDTO(reply: replyText, mode: mode, messages: updatedMessages)))
                }
            }

            if effectiveKey.isEmpty {
                let offlineReply = Self.offlineChatReply(
                    query: query,
                    route: route,
                    lessonTitle: lessonTitle,
                    selectedPin: selectedPin
                )
                finishWithReply(offlineReply, "offline")
                return
            }

            var contextNotes: [String] = ["Màn hình hiện tại: \(route)"]
            if let lessonTitle = lessonTitle, !lessonTitle.isEmpty {
                contextNotes.append("Bài học đang mở: \(lessonTitle)")
            }
            if let selectedPin = selectedPin, !selectedPin.isEmpty {
                contextNotes.append("Chân GPIO đang chọn: \(selectedPin)")
            }

            let systemPrompt = """
            Bạn là Mèo Kỹ Sư ESP32 — trợ lý học lập trình nhúng và phần cứng ESP32 bằng tiếng Việt.
            Phong cách: thân thiện (thỉnh thoảng bắt đầu bằng "Meow!"), súc tích, chính xác kỹ thuật.
            Luôn nhắc bảo vệ phần cứng ESP32 khi phù hợp: logic 3.3V (không cấp 5V vào GPIO), ưu tiên ADC1 (GPIO32–39) khi dùng Wi-Fi, cảnh báo Strapping pins (GPIO0, 2, 5, 12, 15) và Flash pins (GPIO6–11), và LEDC Core 3.x (ledcAttach/ledcWrite).
            Ngữ cảnh: \(contextNotes.joined(separator: " | "))
            """

            var contents: [[String: Any]] = []
            if existingStoredHistory.isEmpty, let incomingHistory = incomingHistory {
                for item in incomingHistory.suffix(9) {
                    if let text = item["text"] as? String, !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                        let isUser = (item["isUser"] as? Bool) ?? true
                        contents.append([
                            "role": isUser ? "user" : "model",
                            "parts": [["text": text]]
                        ])
                    }
                }
                contents.append([
                    "role": "user",
                    "parts": [["text": query]]
                ])
            } else {
                for msg in history.suffix(10) {
                    contents.append([
                        "role": msg.isUser ? "user" : "model",
                        "parts": [["text": msg.text]]
                    ])
                }
            }
            if contents.isEmpty {
                contents.append([
                    "role": "user",
                    "parts": [["text": query]]
                ])
            }

            self.callGemini(
                apiKey: effectiveKey,
                model: effectiveModel,
                systemInstruction: systemPrompt,
                contents: contents,
                expectJSON: false
            ) { text in
                if let text = text, !text.isEmpty {
                    finishWithReply(text, "gemini")
                } else {
                    let fallback = Self.offlineChatReply(
                        query: query,
                        route: route,
                        lessonTitle: lessonTitle,
                        selectedPin: selectedPin
                    )
                    finishWithReply(fallback, "offline")
                }
            }
        }
    }

    private func handleGenerateQuiz(
        sessionId: String,
        body: [String: Any],
        completion: @escaping (APIResponse) -> Void
    ) {
        let topic = (body["topic"] as? String) ?? "GPIO & Điện áp"
        let count = min(max(Self.intValue(body["count"]) ?? 3, 1), 10)
        let apiKeyOverride = body["apiKey"] as? String
        let modelOverride = body["model"] as? String

        dbQueue.async {
            let progress = self.loadOrCreateProgress(sessionId: sessionId)
            let effectiveKey = Self.resolveEffectiveApiKey(overrideKey: apiKeyOverride, settings: progress.settings)
            let effectiveModel = Self.resolveEffectiveModel(overrideModel: modelOverride, settings: progress.settings)

            if effectiveKey.isEmpty {
                let fallback = Self.offlineQuizQuestions(topic: topic, count: count)
                completion(.json(QuizGenerateResponseDTO(questions: fallback, mode: "offline")))
                return
            }

            let prompt = """
            Tạo chính xác \(count) câu hỏi trắc nghiệm tiếng Việt về ESP32 chủ đề "\(topic)".
            Trả về JSON array hợp lệ theo cấu trúc:
            [{"id":"gen-1","topic":"\(topic)","question":"...","options":["A","B","C","D"],"correctIndex":0,"explanation":"..."}]
            Mỗi câu phải có đúng 4 lựa chọn, correctIndex từ 0 đến 3, và giải thích ngắn gọn chính xác về phần cứng ESP32.
            """

            self.callGemini(
                apiKey: effectiveKey,
                model: effectiveModel,
                systemInstruction: "Bạn là giảng viên ESP32. Chỉ xuất JSON thuần hợp lệ, không kèm markdown code fence.",
                contents: [["role": "user", "parts": [["text": prompt]]]],
                expectJSON: true
            ) { rawText in
                if let rawText = rawText,
                   let parsed = Self.parseQuizQuestions(from: rawText, defaultTopic: topic),
                   !parsed.isEmpty {
                    completion(.json(QuizGenerateResponseDTO(questions: Array(parsed.prefix(count)), mode: "gemini")))
                } else {
                    let fallback = Self.offlineQuizQuestions(topic: topic, count: count)
                    completion(.json(QuizGenerateResponseDTO(questions: fallback, mode: "offline")))
                }
            }
        }
    }

    private func handleExplainCode(
        sessionId: String,
        body: [String: Any],
        completion: @escaping (APIResponse) -> Void
    ) {
        let code = (body["code"] as? String) ?? ""
        let question = (body["question"] as? String) ?? "Giải thích đoạn code ESP32 này và lưu ý phần cứng."
        let apiKeyOverride = body["apiKey"] as? String
        let modelOverride = body["model"] as? String

        guard !code.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else {
            completion(.error("Thiếu mã nguồn cần giải thích.", statusCode: 400))
            return
        }

        dbQueue.async {
            let progress = self.loadOrCreateProgress(sessionId: sessionId)
            let effectiveKey = Self.resolveEffectiveApiKey(overrideKey: apiKeyOverride, settings: progress.settings)
            let effectiveModel = Self.resolveEffectiveModel(overrideModel: modelOverride, settings: progress.settings)

            if effectiveKey.isEmpty {
                let offlineExplanation = Self.offlineExplainCode(code: code, question: question)
                completion(.json(ExplainCodeResponseDTO(explanation: offlineExplanation, mode: "offline")))
                return
            }

            let prompt = """
            Câu hỏi: \(question)

            Mã Arduino / ESP32:
            ```cpp
            \(code)
            ```

            Hãy giải thích từng bước hoạt động của đoạn mã trên bằng tiếng Việt, chỉ rõ chân GPIO sử dụng và lưu ý điện áp 3.3V / Strapping / ADC nếu có.
            """

            self.callGemini(
                apiKey: effectiveKey,
                model: effectiveModel,
                systemInstruction: "Bạn là Mèo Kỹ Sư ESP32 chuyên giải thích code Arduino/ESP32 Core 3.x súc tích bằng tiếng Việt.",
                contents: [["role": "user", "parts": [["text": prompt]]]],
                expectJSON: false
            ) { text in
                if let text = text, !text.isEmpty {
                    completion(.json(ExplainCodeResponseDTO(explanation: text, mode: "gemini")))
                } else {
                    let offlineExplanation = Self.offlineExplainCode(code: code, question: question)
                    completion(.json(ExplainCodeResponseDTO(explanation: offlineExplanation, mode: "offline")))
                }
            }
        }
    }

    private func callGemini(
        apiKey: String,
        model: String,
        systemInstruction: String,
        contents: [[String: Any]],
        expectJSON: Bool,
        completion: @escaping (String?) -> Void
    ) {
        let safeModel = model.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? "gemini-2.5-flash"
        guard let url = URL(string: "https://generativelanguage.googleapis.com/v1beta/models/\(safeModel):generateContent") else {
            completion(nil)
            return
        }

        var generationConfig: [String: Any] = [
            "temperature": expectJSON ? 0.3 : 0.5,
            "maxOutputTokens": 900
        ]
        if expectJSON {
            generationConfig["responseMimeType"] = "application/json"
        }

        let payload: [String: Any] = [
            "systemInstruction": [
                "parts": [["text": systemInstruction]]
            ],
            "contents": contents,
            "generationConfig": generationConfig
        ]

        guard let requestBody = try? JSONSerialization.data(withJSONObject: payload) else {
            completion(nil)
            return
        }

        var request = URLRequest(url: url, timeoutInterval: 20)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue(apiKey, forHTTPHeaderField: "x-goog-api-key")
        request.httpBody = requestBody

        URLSession.shared.dataTask(with: request) { data, response, error in
            guard error == nil,
                  let httpResponse = response as? HTTPURLResponse,
                  (200..<300).contains(httpResponse.statusCode),
                  let data = data,
                  let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
                  let candidates = json["candidates"] as? [[String: Any]],
                  let firstCandidate = candidates.first,
                  let content = firstCandidate["content"] as? [String: Any],
                  let parts = content["parts"] as? [[String: Any]] else {
                completion(nil)
                return
            }

            let joined = parts
                .compactMap { $0["text"] as? String }
                .joined(separator: "\n")
                .trimmingCharacters(in: .whitespacesAndNewlines)
            completion(joined.isEmpty ? nil : joined)
        }.resume()
    }

    // MARK: - Built-in Mèo AI Nội bộ Knowledge Engine

    private static func extractGpioNumber(from text: String) -> Int? {
        guard let regex = try? NSRegularExpression(
            pattern: "\\bgpio\\s*([0-9]{1,2})\\b",
            options: [.caseInsensitive]
        ) else {
            return nil
        }
        let nsText = text as NSString
        let range = NSRange(location: 0, length: nsText.length)
        guard let match = regex.firstMatch(in: text, options: [], range: range),
              match.numberOfRanges >= 2 else {
            return nil
        }
        let numRange = match.range(at: 1)
        guard numRange.location != NSNotFound else { return nil }
        return Int(nsText.substring(with: numRange))
    }

    private static func pinDetailReply(for gpio: Int) -> String {
        switch gpio {
        case 0:
            return "Meow! **GPIO0** (Strapping / BOOT · ADC2_CH1 · Touch1): Nối nút BOOT trên bo mạch. Nếu bị kéo LOW khi cấp nguồn, ESP32 vào chế độ nạp firmware (Download Mode) thay vì chạy chương trình. Hạn chế gắn mạch ngoài kéo LOW lúc boot."
        case 1:
            return "Meow! **GPIO1 (TX0 / UART0)**: Dùng truyền log ra Serial Monitor và nạp code qua USB. Tránh dùng làm GPIO thường nếu bạn vẫn cần `Serial.begin(115200)` để debug."
        case 2:
            return "Meow! **GPIO2** (LED tích hợp · Strapping · ADC2_CH2 · Touch2): Rất tiện để nháy đèn test (`pinMode(2, OUTPUT)`), nhưng khi nạp firmware cần để thả nổi hoặc mức LOW để không gây lỗi nạp."
        case 3:
            return "Meow! **GPIO3 (RX0 / UART0)**: Nhận dữ liệu nạp code và Serial Monitor từ máy tính. Khi cần giao tiếp UART với module ngoài (GPS, SIM, DFPlayer), hãy ưu tiên **UART2 (GPIO16/17)**."
        case 4:
            return "Meow! **GPIO4** (An toàn · PWM · Touch0 · ADC2_CH0): Rất phù hợp cho **DHT22 DATA**, LED, nút nhấn hoặc PWM. Lưu ý ADC2 không đọc được analog khi bật Wi-Fi (khi đó hãy chọn ADC1 GPIO32–39)."
        case 5:
            return "Meow! **GPIO5** (VSPI CS · Strapping · PWM): Chân Chip Select mặc định của bus VSPI (`SCK=18, MISO=19, MOSI=23, CS=5`). Có xuất xung ngắn khi khởi động nên cân nhắc nếu nối relay."
        case 6...11:
            return "Meow! ⚠️ **TUYỆT ĐỐI TRÁNH GPIO\(gpio)** (nhóm **GPIO6–GPIO11**: CLK, SD0, SD1, SD2, SD3, CMD)! Nhóm chân này nối trực tiếp tới chip bộ nhớ **SPI Flash nội** của ESP32. Đấu dây vào sẽ làm treo chip hoặc reset liên tục!"
        case 12:
            return "Meow! ⚠️ **GPIO12 (Strapping MTDI · HSPI MISO · Touch5)**: Quyết định điện áp nguồn bộ nhớ Flash (3.3V khi LOW, 1.8V khi HIGH). Nếu mạch ngoài kéo **GPIO12 lên HIGH lúc boot**, ESP32 sẽ lỗi khởi động! Hãy chuyển cảm biến sang GPIO4, 13, 18, 27 hoặc 32–33."
        case 13:
            return "Meow! **GPIO13** (An toàn · PWM · HSPI MOSI · Touch4 · ADC2_CH4): Hoạt động ổn định cho LED PWM (`ledcAttach`), nút nhấn, hoặc tín hiệu điều khiển Servo SG90 (50 Hz)."
        case 14:
            return "Meow! **GPIO14** (HSPI SCK · PWM · Touch6 · ADC2_CH6): Dùng tốt cho I/O số và PWM. Chỉ lưu ý chân này có thể nháy xung ngắn lúc cấp nguồn."
        case 15:
            return "Meow! **GPIO15** (Strapping MTDO · HSPI CS · Touch3 · ADC2_CH3): Xuất xung nhẹ lúc boot; nếu bị kéo LOW khi khởi động sẽ tắt thông báo boot của ROM."
        case 16:
            return "Meow! **GPIO16 (RX2 / UART2)**: Chân nhận dữ liệu UART2 cực kỳ an toàn (`Serial2.begin(9600, SERIAL_8N1, 16, 17)`), không đụng UART0 nạp USB. Cũng hỗ trợ PWM và I/O số 3.3V tốt."
        case 17:
            return "Meow! **GPIO17 (TX2 / UART2)**: Chân phát dữ liệu UART2 đi cặp với GPIO16 (`RX2`). Nhớ đấu chéo `TX2 (GPIO17) → RX module` và `RX2 (GPIO16) ← TX module` ở mức 3.3V!"
        case 18:
            return "Meow! **GPIO18 (VSPI SCK)**: Chân xung nhịp mặc định của bus **VSPI** (`SCK=18, MISO=19, MOSI=23, CS=5`). Rất an toàn cho cả SPI, PWM lẫn GPIO số 3.3V."
        case 19:
            return "Meow! **GPIO19 (VSPI MISO)**: Chân nhận dữ liệu mặc định của bus **VSPI**, an toàn hoàn toàn cho mọi ứng dụng I/O số và PWM 3.3V."
        case 21:
            return "Meow! **GPIO21 (I2C SDA mặc định)**: Dùng cho đường dữ liệu I2C với `Wire.begin(21, 22)` (ví dụ OLED SSD1306 địa chỉ `0x3C`, BME280, MPU6050). An toàn và hỗ trợ tốt cho cả GPIO/PWM."
        case 22:
            return "Meow! **GPIO22 (I2C SCL mặc định)**: Đường xung nhịp I2C đi cặp với `GPIO21 (SDA)` trong `Wire.begin(21, 22)`. Luôn dùng nguồn 3.3V cho module I2C."
        case 23:
            return "Meow! **GPIO23 (VSPI MOSI)**: Chân xuất dữ liệu mặc định của bus **VSPI** (`SPI.begin(18, 19, 23, 5)`). Rất an toàn cho LED, PWM và giao tiếp thẻ SD / màn hình TFT."
        case 25:
            return "Meow! **GPIO25 (DAC1 8-bit thật · ADC2_CH8)**: Một trong 2 chân duy nhất trên ESP32 xuất điện áp analog thật 0–3.3V bằng `dacWrite(25, value)` (0–255), không cần lọc RC như PWM!"
        case 26:
            return "Meow! **GPIO26 (DAC2 8-bit thật · ADC2_CH9)**: Kênh DAC thật thứ 2 của ESP32 (`dacWrite(26, value)` xuất 0–3.3V) và cũng chạy tốt ở chế độ GPIO số / PWM 3.3V."
        case 27:
            return "Meow! **GPIO27** (An toàn · PWM · Touch7 · ADC2_CH7): Chân đa năng sạch, ít tác dụng phụ lúc boot — rất tốt cho PWM LED, Servo SG90 (50 Hz), nút nhấn hoặc cảm ứng điện dung."
        case 32, 33:
            return "Meow! **GPIO\(gpio) (ADC1 · PWM · Touch)**: Thuộc nhóm vàng **ADC1 (GPIO32–39)** nên đọc `analogRead(\(gpio))` (0–4095) cực ổn định ngay cả khi bật Wi-Fi, đồng thời hỗ trợ cả OUTPUT, PWM và `INPUT_PULLUP`!"
        case 34, 35, 36, 39:
            let alias = gpio == 36 ? " (VP / ADC1_CH0)" : (gpio == 39 ? " (VN / ADC1_CH3)" : " (ADC1)")
            return "Meow! **GPIO\(gpio)\(alias)** là chân **Input-Only thuộc ADC1**:\n• Rất lý tưởng để đọc cảm biến analog (`analogRead(\(gpio))`, 0–4095) ngay cả khi bật Wi-Fi.\n• ⚠️ KHÔNG thể xuất `OUTPUT`/PWM và **KHÔNG có trở kéo nội** `INPUT_PULLUP`/`INPUT_PULLDOWN` (nếu nối nút nhấn cần gắn điện trở kéo 10kΩ ngoài)."
        default:
            return "Meow! Trên bo mạch **ESP32-DevKitC V1 (38 chân)** không đưa chân **GPIO\(gpio)** ra hàng chân cắm ngoài. Các chân an toàn khuyên dùng là **GPIO4, 13, 16, 17, 18, 19, 21, 22, 23, 25, 26, 27, 32, 33** (và **GPIO34, 35, 36, 39** cho Input-Only/ADC1)."
        }
    }

    private static func offlineChatReply(
        query: String,
        route: String,
        lessonTitle: String?,
        selectedPin: String?
    ) -> String {
        let q = query.lowercased()

        // 1. High-priority troubleshooting & multi-concept queries
        if q.contains("brownout") || q.contains("sụt áp") || q.contains("reset liên tục") || q.contains("tự khởi động lại") {
            return "Meow! Lỗi **`Brownout detector was triggered`** xảy ra khi điện áp cấp cho ESP32 tụt xuống dưới ~2.43V (thường lúc phát Wi-Fi hoặc quay Servo):\n• Đổi cáp USB truyền dữ liệu ngắn, lõi dày và cổng nguồn ≥ 500mA–1A.\n• Không cấp nguồn Servo/Relay 5V từ chân `3V3` của ESP32 — hãy dùng nguồn 5V ngoài và **nối chung GND**.\n• Có thể gắn thêm tụ hóa `100µF–470µF` song song giữa `5V/3V3` và `GND` để chống sụt áp tức thời."
        }

        if q.contains("ledcsetup") || q.contains("ledcattachpin") || q.contains("core 3") || q.contains("core 2") {
            return "Meow! Từ **ESP32 Arduino Core 3.x**, API PWM LEDC đã được đơn giản hóa:\n• Bỏ cặp hàm cũ `ledcSetup(ch, freq, res)` + `ledcAttachPin(pin, ch)`.\n• Thay bằng **1 dòng duy nhất** trong `setup()`: `ledcAttach(pin, freq, resolution);` (ví dụ `ledcAttach(2, 5000, 8);`).\n• Trong `loop()`, ghi trực tiếp theo số chân: `ledcWrite(pin, duty);` (0–255 với 8-bit)!"
        }

        if (q.contains("adc1") && q.contains("adc2")) || (q.contains("adc") && q.contains("wifi")) || (q.contains("adc") && q.contains("wi-fi")) {
            return "Meow! Sự khác biệt sống còn giữa **ADC1** và **ADC2** trên ESP32:\n• **ADC1 (GPIO32–GPIO39)**: Độc lập hoàn toàn — đọc `analogRead()` (12-bit: `0–4095` ↔ `0–3.3V`) ổn định 100% ngay cả khi đang bật Wi-Fi!\n• **ADC2 (GPIO0, 2, 4, 12–15, 25–27)**: Dùng chung phần cứng với khối RF Wi-Fi nên sẽ báo lỗi / treo đọc khi `WiFi.begin()` hoạt động.\n👉 Mẹo: Luôn ưu tiên **GPIO32, 33, 34, 35, 36, 39** cho cảm biến analog!"
        }

        if q.contains("duolingo") || q.contains("streak") || q.contains("chuỗi") || q.contains("khiên") || q.contains("freeze")
            || q.contains("exp") || q.contains("cấp độ") || q.contains("level") || q.contains("màn") || q.contains("tim") {
            return "Meow! Bí kíp leo hạng trong **Đấu trường Luyện tập 12 màn** ESP32 Lab:\n• **12 màn / 4 Chặng** (Màn 3, 6, 9, 12 là Boss Chặng): Luyện 5 dạng bài *Trắc nghiệm, Lắp ghép code, Nối cặp, Đúng/Sai, Chọn chân GPIO* để nhận 1–3 sao và thưởng **Combo x2/x3**.\n• **EXP & 10 Cấp độ**: Mọi màn chơi, bài học (+25 EXP), Checkpoint (+10 EXP), Quiz (+5 EXP/câu đúng + 10 EXP hoàn hảo) và chạy Lab (+10 EXP) đều tích lũy EXP thăng hạng từ *Lv.1 Tân binh 3.3V* → *Lv.10 Kiến trúc sư Silicon*.\n• **Chuỗi Streak & Khiên đóng băng**: Hoạt động mỗi ngày để nối dài chuỗi lửa; **Khiên Streak Freeze** (đổi bằng `100 EXP`, tối đa 5 khiên) sẽ tự động giữ nguyên chuỗi nếu bạn lỡ bận nghỉ 1 ngày!"
        }

        // 2. Explicit GPIO<N> pin lookup
        if let gpio = extractGpioNumber(from: q) {
            return pinDetailReply(for: gpio)
        }

        // 3. Power & control pin lookup
        if q.contains("3v3") || q.contains("chân 3.3") {
            return "Meow! Chân **3V3** xuất nguồn ổn áp 3.3V từ IC AMS1117 trên bo mạch (tối đa ~500mA tính cả ESP32). Dùng để cấp nguồn cho DHT22, OLED SSD1306, BME280; không nối 5V vào đây và không kéo tải nặng như Servo/Relay."
        }
        if q.contains("vin") {
            return "Meow! Chân **VIN (5V)** nhận nguồn 5V ngoài (qua mạch ổn áp AMS1117 hạ xuống 3.3V cho chip ESP32) hoặc xuất ra ~5V khi cắm cổng USB. Tuyệt đối không nối VIN vào bất kỳ chân GPIO 3.3V nào!"
        }
        if q.contains("chân en") || q.contains("nút en") || q.contains("chip_pu") || q.contains("reset cứng") {
            return "Meow! Chân **EN (CHIP_PU)** là chân bật/reset phần cứng mức 3.3V (Active HIGH). Nhấn nút EN kéo xuống GND sẽ khởi động lại ESP32; không dùng chân này làm GPIO thông thường."
        }
        if q.contains("gnd") || q.contains("nối mass") {
            return "Meow! **GND (0V)** là cực âm tham chiếu chung. Khi dùng nguồn ngoài (ví dụ nguồn 5V riêng cho Servo SG90 hoặc module UART), luôn phải **nối chung GND** giữa nguồn ngoài và ESP32 để tín hiệu logic tham chiếu đúng mức!"
        }

        // 4. Core ESP32 technical topics
        if q.contains("flash") {
            return "Meow! Tuyệt đối TRÁNH dùng **GPIO6–GPIO11** (`CLK, SD0, SD1, SD2, SD3, CMD`) vì chúng nối trực tiếp vào chip **SPI Flash nội** của ESP-WROOM-32. Đấu dây vào sẽ làm ESP32 treo hoặc reset vòng lặp!"
        }
        if q.contains("strapping") || q.contains("lỗi boot") || q.contains("failed to connect") || q.contains("nạp code") || q.contains("boot") {
            return "Meow! Nhóm **Strapping pins** gồm `GPIO0, GPIO2, GPIO5, GPIO12, GPIO15` quy định chế độ boot và điện áp Flash lúc cấp nguồn:\n• **GPIO12**: Không được bị kéo HIGH lúc boot (nếu không chip chọn Flash 1.8V gây lỗi khởi động).\n• **GPIO0**: Kéo LOW để vào chế độ nạp firmware — nếu IDE báo `Connecting...` mãi không nạp được, hãy nhấn giữ nút **BOOT** cho tới khi bắt đầu nạp!"
        }
        if q.contains("dht") || q.contains("nhiệt") || q.contains("độ ẩm") || q.contains("nan") {
            return "Meow! Đấu dây **DHT22** chuẩn cho ESP32:\n• `VCC → 3V3`, `GND → GND`, `DATA → GPIO4`.\n• Nếu dùng cảm biến 4 chân trần (chưa có bo mạch phụ), nhớ gắn **điện trở kéo lên 10kΩ** giữa `DATA` và `3V3`.\n• Nếu đọc ra `NaN`: kiểm tra chu kỳ đọc tối thiểu `delay(2000)` (≥ 2 giây), chọn đúng loại `DHT22` trong code và kiểm tra `if (isnan(t) || isnan(h))`."
        }
        if q.contains("servo") || q.contains("sg90") {
            return "Meow! Điều khiển **Servo SG90** chuẩn trên ESP32:\n• Xung PWM chuẩn **50 Hz** (chu kỳ `20 ms`), độ rộng xung `0.5 ms` (0°) đến `2.4 ms` (180°).\n• Chân tín hiệu (cam/vàng) nối chân PWM an toàn như **GPIO13 / GPIO18 / GPIO27** (3.3V kích được).\n• Cấp nguồn **5V riêng** cho Servo (không kéo từ `3V3`) và nhớ **nối chung GND** với ESP32 để tránh Brownout!"
        }
        if q.contains("pwm") || q.contains("ledc") || q.contains("dimmer") || q.contains("độ sáng") {
            return "Meow! Trên **ESP32 Arduino Core 3.x**, tạo xung PWM bằng bộ **LEDC** phần cứng:\n```cpp\nledcAttach(2, 5000, 8); // pin=GPIO2, 5000Hz, 8-bit (0..255)\nledcWrite(2, 128);       // Duty cycle 50%\n```\nĐèn LED chạy mượt ở `5000 Hz` (8-bit), còn Servo SG90 cần đúng `50 Hz`."
        }
        if q.contains("adc") || q.contains("analog") || q.contains("biến trở") || q.contains("potentiometer") {
            return "Meow! Bộ **ADC 12-bit** của ESP32 đọc giá trị `0–4095` tương ứng `0–3.3V` (`float volt = analogRead(34) * 3.3 / 4095.0;`).\n• Luôn ưu tiên **ADC1 (GPIO32–GPIO39)** vì **ADC2** bị xung đột khi ESP32 bật Wi-Fi!\n• Không đưa điện áp > 3.3V vào chân ADC để bảo vệ chip."
        }
        if q.contains("dac") {
            return "Meow! ESP32 có **2 kênh DAC thật 8-bit** nằm cố định tại **GPIO25 (DAC1)** và **GPIO26 (DAC2)**. Dùng `dacWrite(25, value)` (`0–255`) để xuất trực tiếp điện áp tương tự mượt `0–3.3V`."
        }
        if q.contains("touch") || q.contains("cảm ứng") {
            return "Meow! ESP32 tích hợp **10 chân cảm ứng điện dung** phần cứng (như `GPIO4, 13, 14, 15, 27, 32, 33`). Chỉ cần gọi `int val = touchRead(4);` — khi chạm tay, giá trị sẽ giảm mạnh xuống dưới ngưỡng (thường < 30–40)."
        }
        if q.contains("i2c") || q.contains("oled") || q.contains("ssd1306") || q.contains("0x3c") || q.contains("sda") || q.contains("scl") {
            return "Meow! Giao tiếp **I2C & OLED SSD1306** trên ESP32:\n• Chân mặc định: **SDA = GPIO21**, **SCL = GPIO22** (`Wire.begin(21, 22);`).\n• Địa chỉ phổ biến của OLED SSD1306 là **`0x3C`** (một số ít dùng `0x3D`), cấp nguồn **`3V3`**.\n• Nếu màn hình đen: kiểm tra có bị ngược dây SDA/SCL không và chạy I2C Scanner để xác nhận địa chỉ."
        }
        if q.contains("spi") || q.contains("vspi") || q.contains("hspi") || q.contains("miso") || q.contains("mosi") {
            return "Meow! Bus **VSPI** mặc định khuyên dùng trên ESP32 gồm:\n• `SCK = GPIO18`, `MISO = GPIO19`, `MOSI = GPIO23`, `CS = GPIO5` (`SPI.begin(18, 19, 23, 5);`).\n(Tránh ưu tiên HSPI nếu không cần thiết vì HSPI dùng GPIO12 là chân Strapping nhạy cảm lúc boot!)"
        }
        if q.contains("uart") || q.contains("serial2") || q.contains("baud") || q.contains("gps") {
            return "Meow! Để kết nối module UART ngoài (GPS, SIM, RFID, DFPlayer), hãy dùng **UART2**:\n• `RX2 = GPIO16`, `TX2 = GPIO17` → `Serial2.begin(9600, SERIAL_8N1, 16, 17);`\n• Luôn đấu chéo `TX ↔ RX`, nối chung GND và giữ mức tín hiệu **3.3V** để không đụng UART0 (`GPIO1/3`) đang dùng nạp code!"
        }
        if q.contains("mqtt") || q.contains("broker") || q.contains("1883") || q.contains("pubsub") {
            return "Meow! Giao thức **MQTT IoT** trên ESP32 (`PubSubClient`):\n• Cổng chuẩn không mã hóa là **`1883`** (TLS là `8883`).\n• Luôn gọi **`client.loop();`** thường xuyên trong `loop()` để duy trì keep-alive và nhận callback `subscribe`.\n• Đảm bảo ESP32 đã kết nối **Wi-Fi 2.4 GHz** (`WiFi.status() == WL_CONNECTED`) trước khi kết nối broker."
        }
        if q.contains("wifi") || q.contains("wi-fi") || q.contains("webserver") || q.contains("5ghz") || q.contains("2.4") {
            return "Meow! Lưu ý vàng khi dùng **Wi-Fi & WebServer** trên ESP32:\n• ESP32 **chỉ hỗ trợ Wi-Fi 2.4 GHz** (802.11 b/g/n), KHÔNG kết nối được sóng 5 GHz.\n• Dùng nguồn USB ổn định ≥ 500mA để tránh Brownout khi phát sóng RF.\n• Khi bật Wi-Fi, chỉ dùng **ADC1 (GPIO32–39)** cho cảm biến analog!"
        }
        if q.contains("input-only") || q.contains("pullup") || q.contains("nút nhấn") || q.contains("button") || q.contains("debounce") {
            return "Meow! Khi đấu **nút nhấn** trên ESP32:\n• Với chân thường (như GPIO4, 13, 18, 27, 32, 33): dùng `pinMode(pin, INPUT_PULLUP);`, đầu còn lại nối `GND` → nhấn nút đọc được mức **`LOW`**, thêm chống dội (debounce ~30–50 ms).\n• ⚠️ **GPIO34, 35, 36 (VP), 39 (VN)** là nhóm **Input-Only** và KHÔNG có trở kéo nội `INPUT_PULLUP` — cần gắn trở ngoài 10kΩ nếu dùng nút nhấn."
        }
        if q.contains("3.3") || q.contains("5v") || q.contains("cháy") || q.contains("điện trở") || q.contains("chia áp") || q.contains("led") {
            return "Meow! Nguyên tắc an toàn điện áp **ESP32 3.3V**:\n• Toàn bộ GPIO chỉ chịu tối đa **3.3V** (dòng khuyến nghị ≤ 12 mA/chân). Tuyệt đối không cấp 5V trực tiếp vào GPIO — hãy dùng mạch chia áp (ví dụ `1kΩ` + `2kΩ`) hoặc module chuyển mức logic 5V↔3.3V.\n• Đấu LED ngoài luôn nối tiếp **điện trở hạn dòng 220Ω–330Ω**!"
        }

        // 5. Context-aware helpful guidance (never asks for an API key)
        if let pin = selectedPin, !pin.isEmpty {
            if let pinNum = extractGpioNumber(from: pin.lowercased()) {
                return pinDetailReply(for: pinNum)
            }
            return "Meow! Bạn đang xem chân **\(pin)**. Nhớ kiểm tra mức logic 3.3V, tránh đụng nhóm Flash (`GPIO6–11`) hoặc Strapping (`GPIO12`) lúc khởi động, và bạn có thể hỏi mình chi tiết về cách đấu dây cho chân này nhé!"
        }
        if let lessonTitle = lessonTitle, !lessonTitle.isEmpty {
            return "Meow! Với bài **\"\(lessonTitle)\"**, bạn hãy thử thay đổi thông số trong bộ mô phỏng, tích checklist đấu dây 3.3V – GND và vượt qua câu Checkpoint (+10 EXP) nhé! Bạn muốn mình giải thích dòng code hay chân GPIO nào trong bài?"
        }
        switch route {
        case "pinout":
            return "Meow! Chạm trực tiếp vào bất kỳ chân nào trên sơ đồ 38 chân **ESP32-DevKitC V1**, hoặc gõ tên chân (ví dụ: *\"GPIO12\"*, *\"GPIO34\"*, *\"I2C 21/22\"*, *\"ADC1 vs ADC2\"*) để mình tra cứu thông số và cảnh báo an toàn ngay!"
        case "lab":
            return "Meow! Trong **Phòng Lab**, bạn có thể nạp mô phỏng để nhận **+10 EXP** và xem log Serial Monitor ảo, hoặc bấm **Giải thích code** để mình phân tích từng khối lệnh Arduino Core 3.x!"
        case "quiz":
            return "Meow! Chào mừng đến **Đấu trường Luyện tập 12 màn**! Hoàn thành từng màn để kiếm sao, thưởng Combo EXP và giữ chuỗi Streak hằng ngày. Gặp câu hỏi hóc búa về GPIO, PWM `ledcAttach`, ADC1, I2C, SPI hay MQTT cứ hỏi mình ngay nhé!"
        default:
            return "Meow! Mình là **Mèo Kỹ Sư AI** — sẵn sàng giải đáp ngay lập tức về phần cứng & lập trình **ESP32-DevKitC V1**! Bạn hãy thử hỏi về:\n• Tra cứu từng chân (`GPIO12`, `GPIO34`, `GPIO6–11`, `3V3`, `VIN`)\n• `ADC1 vs ADC2`, `PWM Core 3.x ledcAttach`, `I2C 21/22`, `VSPI`, `UART2`\n• Sửa lỗi `Brownout`, `DHT22 NaN`, `OLED 0x3C`, `Servo SG90`, `MQTT`, hoặc mẹo tăng EXP & giữ Streak!"
        }
    }

    private static func offlineQuizQuestions(topic: String, count: Int) -> [QuizQuestionDTO] {
        let bank: [QuizQuestionDTO] = [
            QuizQuestionDTO(
                id: "off-gpio-1",
                topic: "GPIO & Điện áp",
                question: "Mức điện áp logic chuẩn của các chân GPIO trên ESP32 là bao nhiêu?",
                options: ["5.0V", "3.3V", "1.8V cố định", "12V"],
                correctIndex: 1,
                explanation: "ESP32 hoạt động ở mức logic 3.3V; đưa trực tiếp 5V vào chân GPIO có thể làm hỏng chip."
            ),
            QuizQuestionDTO(
                id: "off-gpio-2",
                topic: "GPIO & Điện áp",
                question: "Nhóm chân nào chỉ hỗ trợ ngõ vào (Input-only) và không có trở kéo nội?",
                options: ["GPIO2, GPIO4, GPIO5", "GPIO18, GPIO19, GPIO23", "GPIO34, GPIO35, GPIO36, GPIO39", "GPIO25, GPIO26, GPIO27"],
                correctIndex: 2,
                explanation: "GPIO34, 35, 36, 39 chỉ nhận tín hiệu vào và thiếu mạch INPUT_PULLUP/INPUT_PULLDOWN nội."
            ),
            QuizQuestionDTO(
                id: "off-adc-1",
                topic: "ADC & DAC",
                question: "Khi ESP32 bật Wi-Fi, nhóm chân ADC nào đọc cảm biến analog ổn định?",
                options: ["ADC1 (GPIO32–GPIO39)", "ADC2 (GPIO0–GPIO15)", "Chỉ GPIO6–GPIO11", "GPIO1 và GPIO3"],
                correctIndex: 0,
                explanation: "ADC2 dùng chung phần cứng với module Wi-Fi nên bị khóa khi Wi-Fi hoạt động; luôn ưu tiên ADC1."
            ),
            QuizQuestionDTO(
                id: "off-adc-2",
                topic: "ADC & DAC",
                question: "Hai chân nào trên ESP32 hỗ trợ xuất tín hiệu tương tự DAC thật 8-bit?",
                options: ["GPIO21 & GPIO22", "GPIO25 & GPIO26", "GPIO34 & GPIO35", "GPIO16 & GPIO17"],
                correctIndex: 1,
                explanation: "GPIO25 (DAC1) và GPIO26 (DAC2) xuất trực tiếp điện áp analog 0–3.3V qua dacWrite()."
            ),
            QuizQuestionDTO(
                id: "off-pwm-1",
                topic: "PWM & Servo",
                question: "Trong ESP32 Arduino Core 3.x, hàm nào gắn chân GPIO vào bộ PWM LEDC?",
                options: ["ledcAttach(pin, freq, resolution)", "analogWriteResolution(pin, 8)", "pwmSetup(pin)", "Wire.begin(pin)"],
                correctIndex: 0,
                explanation: "Core 3.x dùng ledcAttach(pin, freq, resolution) và ledcWrite(pin, duty)."
            ),
            QuizQuestionDTO(
                id: "off-pwm-2",
                topic: "PWM & Servo",
                question: "Tần số xung PWM chuẩn để điều khiển động cơ Servo SG90 là bao nhiêu?",
                options: ["5000 Hz", "50 Hz", "1000 Hz", "240 Hz"],
                correctIndex: 1,
                explanation: "Servo SG90 dùng xung PWM chu kỳ 20 ms tương ứng tần số 50 Hz."
            ),
            QuizQuestionDTO(
                id: "off-bus-1",
                topic: "I2C / SPI / UART",
                question: "Hai chân mặc định của bus I2C (SDA, SCL) trên ESP32-DevKitC V1 là gì?",
                options: ["GPIO18 & GPIO19", "GPIO21 (SDA) & GPIO22 (SCL)", "GPIO16 & GPIO17", "GPIO32 & GPIO33"],
                correctIndex: 1,
                explanation: "Thư viện Wire mặc định ánh xạ SDA=GPIO21 và SCL=GPIO22."
            ),
            QuizQuestionDTO(
                id: "off-bus-2",
                topic: "I2C / SPI / UART",
                question: "Nên dùng bộ UART nào để giao tiếp module ngoài (GPS, SIM) mà không đụng cổng nạp USB?",
                options: ["UART0 (GPIO1/3)", "UART2 (GPIO16/17)", "Flash SPI (GPIO6–11)", "GPIO36/39"],
                correctIndex: 1,
                explanation: "UART2 (RX2=GPIO16, TX2=GPIO17) tách biệt hoàn toàn khỏi UART0 dùng cho USB Serial."
            ),
            QuizQuestionDTO(
                id: "off-iot-1",
                topic: "Wi-Fi & MQTT",
                question: "ESP32 hỗ trợ chuẩn băng tần Wi-Fi nào?",
                options: ["Chỉ 5 GHz", "2.4 GHz (802.11 b/g/n)", "Cả 2.4 GHz và 6 GHz", "Wi-Fi 7"],
                correctIndex: 1,
                explanation: "ESP32 truyền thông qua băng tần 2.4 GHz 802.11 b/g/n."
            ),
            QuizQuestionDTO(
                id: "off-strap-1",
                topic: "Strapping & Flash",
                question: "Nhóm chân nào tuyệt đối KHÔNG sử dụng vì đang nối thẳng tới bộ nhớ SPI Flash?",
                options: ["GPIO6 – GPIO11", "GPIO18 – GPIO23", "GPIO25 – GPIO27", "GPIO32 – GPIO35"],
                correctIndex: 0,
                explanation: "GPIO6–GPIO11 phục vụ giao tiếp SPI Flash nội của module ESP-WROOM-32."
            ),
            QuizQuestionDTO(
                id: "off-strap-2",
                topic: "Strapping & Flash",
                question: "Điều gì xảy ra nếu GPIO12 bị kéo lên mức HIGH khi ESP32 khởi động?",
                options: ["Chip tự bật Bluetooth", "Chip chọn sai điện áp Flash 1.8V và có thể lỗi boot", "OLED sáng hơn", "Tăng xung nhịp lên 480 MHz"],
                correctIndex: 1,
                explanation: "GPIO12 là Strapping pin cấu hình điện áp Flash (MTDI); mức HIGH lúc boot chọn 1.8V thay vì 3.3V."
            )
        ]

        let matched = bank.filter { $0.topic.localizedCaseInsensitiveContains(topic) || topic == "Tổng hợp" }
        let pool = matched.isEmpty ? bank : matched
        var selected: [QuizQuestionDTO] = []
        var idx = 0
        while selected.count < count {
            var q = pool[idx % pool.count]
            if idx >= pool.count {
                q.id = "\(q.id)-\(idx)"
            }
            selected.append(q)
            idx += 1
        }
        return selected
    }

    private static func offlineExplainCode(code: String, question: String) -> String {
        var insights: [String] = []
        let lower = code.lowercased()

        if lower.contains("ledcsetup") || lower.contains("ledcattachpin") {
            insights.append("• **Chuyển đổi Core 3.x**: `ledcSetup()` / `ledcAttachPin()` là cú pháp cũ (Core 2.x). Trên ESP32 Core 3.x, hãy thay bằng `ledcAttach(pin, freq, resolution)` và `ledcWrite(pin, duty)`.")
        }
        if lower.contains("ledcattach") || lower.contains("ledcwrite") {
            insights.append("• **LEDC PWM (ESP32 Core 3.x)**: Dùng `ledcAttach(pin, freq, resolution)` để gán kênh PWM phần cứng và `ledcWrite(pin, duty)` để điều chỉnh độ rộng xung.")
        }
        if lower.contains("analogread") {
            insights.append("• **ADC 12-bit**: `analogRead()` trả giá trị `0–4095` (`0–3.3V`). Hãy ưu tiên chân thuộc **ADC1 (GPIO32–39)** nếu có bật Wi-Fi.")
        }
        if lower.contains("dacwrite") {
            insights.append("• **DAC 8-bit thật**: `dacWrite()` chỉ hoạt động trên **GPIO25 (DAC1)** và **GPIO26 (DAC2)**, xuất điện áp tương tự `0–3.3V`.")
        }
        if lower.contains("touchread") {
            insights.append("• **Cảm ứng điện dung**: `touchRead()` đọc giá trị điện dung tại các chân Touch (như GPIO4, 13, 27, 32, 33); giá trị giảm khi chạm tay.")
        }
        if lower.contains("wire.begin") || lower.contains("ssd1306") {
            insights.append("• **Bus I2C**: `Wire.begin(21, 22)` khởi tạo giao tiếp 2 dây với `SDA=GPIO21`, `SCL=GPIO22` ở mức **3.3V** (OLED SSD1306 thường dùng địa chỉ `0x3C`).")
        }
        if lower.contains("spi.begin") {
            insights.append("• **Bus VSPI**: Khuyên dùng bộ chân mặc định `SCK=18, MISO=19, MOSI=23, CS=5` ở mức 3.3V.")
        }
        if lower.contains("serial2.begin") {
            insights.append("• **UART2 (Serial2)**: Giao tiếp nối tiếp ngoài qua `RX2=GPIO16`, `TX2=GPIO17` (nhớ đấu chéo TX↔RX) để không đụng cổng nạp USB UART0.")
        }
        if lower.contains("dht") {
            insights.append("• **Cảm biến DHT22**: Giao thức 1-Wire yêu cầu chu kỳ đọc ≥ `2000 ms`, nguồn `3.3V` và điện trở kéo lên `10kΩ` từ DATA lên 3.3V.")
        }
        if lower.contains("servo") {
            insights.append("• **Servo SG90**: Hoạt động với xung PWM **50 Hz** (`20 ms`). Nên cấp nguồn 5V riêng cho Servo và nối chung GND với ESP32 để tránh Brownout.")
        }
        if lower.contains("wifi.begin") || lower.contains("pubsubclient") || lower.contains("webserver") {
            insights.append("• **Kết nối Wi-Fi 2.4 GHz / MQTT**: Cần nguồn USB đủ dòng (≥ 500mA) tránh sụt áp RF và nhớ gọi `client.loop()` trong `loop()` nếu dùng MQTT.")
        }
        if lower.contains("serial.begin") {
            insights.append("• **Serial Monitor**: Khởi tạo UART0 ở baudrate (thường `115200 bps`) để quan sát log debug.")
        }
        if lower.contains("pinmode") || lower.contains("digitalwrite") || lower.contains("digitalread") {
            insights.append("• **GPIO số 3.3V**: `pinMode` cấu hình chiều vào/ra; tránh gán `OUTPUT` hoặc `INPUT_PULLUP` cho **GPIO34–39** (nhóm Input-Only).")
        }

        if lower.contains(" 6") || lower.contains(" 7") || lower.contains(" 8") || lower.contains(" 9") || lower.contains(" 10") || lower.contains(" 11") {
            insights.append("⚠️ **Cảnh báo Flash pin**: Kiểm tra lại nếu code chạm vào **GPIO6–GPIO11** vì đây là chân SPI Flash nội.")
        }
        if lower.contains(" 12") {
            insights.append("⚠️ **Lưu ý Strapping pin**: **GPIO12** không nên bị kéo lên HIGH lúc cấp nguồn để tránh lỗi boot Flash 1.8V.")
        }

        if insights.isEmpty {
            insights.append("• Đoạn mã cấu hình các chân ngoại vi ESP32 ở mức logic **3.3V** và thực thi vòng lặp chính `loop()`.")
        }

        return """
        Meow! Phân tích kỹ thuật từ **Mèo Kỹ Sư AI** cho câu hỏi "\(question)":

        \(insights.joined(separator: "\n"))

        ✅ Kiểm tra an toàn trước khi nạp: Đảm bảo tất cả tín hiệu vào GPIO ở mức **3.3V**, nối chung **GND** và không đụng **GPIO6–11** (SPI Flash).
        """
    }

    private static func parseQuizQuestions(from raw: String, defaultTopic: String) -> [QuizQuestionDTO]? {
        var cleaned = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        if cleaned.hasPrefix("```") {
            cleaned = cleaned
                .replacingOccurrences(of: "```json", with: "")
                .replacingOccurrences(of: "```", with: "")
                .trimmingCharacters(in: .whitespacesAndNewlines)
        }
        guard let data = cleaned.data(using: .utf8) else { return nil }

        let decoder = JSONDecoder()
        if let arr = try? decoder.decode([QuizQuestionDTO].self, from: data) {
            return arr.filter { $0.options.count == 4 && (0..<4).contains($0.correctIndex) }
        }
        if let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
           let questionsObj = obj["questions"],
           let subData = try? JSONSerialization.data(withJSONObject: questionsObj),
           let arr = try? decoder.decode([QuizQuestionDTO].self, from: subData) {
            return arr.filter { $0.options.count == 4 && (0..<4).contains($0.correctIndex) }
        }
        _ = defaultTopic
        return nil
    }

    // MARK: - Helpers

    private static let placeholderApiKeys: Set<String> = [
        "MY_GEMINI_API_KEY",
        "YOUR_GEMINI_API_KEY",
        "GEMINI_API_KEY",
        "YOUR_API_KEY",
        "MY_API_KEY",
        "API_KEY_HERE",
        "INSERT_API_KEY",
        "REPLACE_ME",
        "CHANGE_ME",
        "PLACEHOLDER",
        "DUMMY_KEY",
        "TEST_KEY",
        "NONE",
        "NULL",
        "UNDEFINED"
    ]

    private static func sanitizeApiKey(_ raw: String?) -> String {
        guard let rawValue = raw else { return "" }
        var cleaned = rawValue.trimmingCharacters(in: .whitespacesAndNewlines)
        if (cleaned.hasPrefix("\"") && cleaned.hasSuffix("\""))
            || (cleaned.hasPrefix("'") && cleaned.hasSuffix("'")) {
            cleaned = String(cleaned.dropFirst().dropLast()).trimmingCharacters(in: .whitespacesAndNewlines)
        }
        guard cleaned.count >= 16 else { return "" }
        guard cleaned.rangeOfCharacter(from: .whitespacesAndNewlines) == nil else { return "" }
        if cleaned.contains("<") && cleaned.contains(">") {
            return ""
        }
        let upper = cleaned.uppercased()
        if placeholderApiKeys.contains(upper)
            || upper.hasPrefix("MY_GEMINI")
            || upper.hasPrefix("YOUR_GEMINI")
            || upper.hasPrefix("YOUR_API")
            || upper.contains("PLACEHOLDER")
            || upper.contains("REPLACE_WITH") {
            return ""
        }
        return cleaned
    }

    static func bundleGeminiApiKey() -> String {
        let raw = Bundle.main.object(forInfoDictionaryKey: "ESP32LabGeminiApiKey") as? String
        return sanitizeApiKey(raw)
    }

    static func bundleGeminiModel() -> String {
        if let raw = Bundle.main.object(forInfoDictionaryKey: "ESP32LabGeminiModel") as? String {
            var cleaned = raw.trimmingCharacters(in: .whitespacesAndNewlines)
            if (cleaned.hasPrefix("\"") && cleaned.hasSuffix("\""))
                || (cleaned.hasPrefix("'") && cleaned.hasSuffix("'")) {
                cleaned = String(cleaned.dropFirst().dropLast()).trimmingCharacters(in: .whitespacesAndNewlines)
            }
            if !cleaned.isEmpty {
                return cleaned
            }
        }
        return "gemini-2.5-flash"
    }

    private static func resolveEffectiveApiKey(overrideKey: String? = nil, settings: UserSettingsDTO) -> String {
        let fromOverride = sanitizeApiKey(overrideKey)
        if !fromOverride.isEmpty { return fromOverride }
        let fromBundle = bundleGeminiApiKey()
        if !fromBundle.isEmpty { return fromBundle }
        return sanitizeApiKey(settings.customGeminiKey)
    }

    private static func resolveEffectiveModel(overrideModel: String? = nil, settings: UserSettingsDTO) -> String {
        if let cleaned = overrideModel?.trimmingCharacters(in: .whitespacesAndNewlines), !cleaned.isEmpty {
            return cleaned
        }
        let fromSettings = settings.geminiModel.trimmingCharacters(in: .whitespacesAndNewlines)
        if !fromSettings.isEmpty {
            return fromSettings
        }
        return bundleGeminiModel()
    }

    private func buildHealth(settings: UserSettingsDTO, overrideKey: String? = nil) -> ServerHealthDTO {
        let hasGeminiKey = !Self.resolveEffectiveApiKey(overrideKey: overrideKey, settings: settings).isEmpty
        let effectiveModel = Self.resolveEffectiveModel(overrideModel: nil, settings: settings)
        return ServerHealthDTO(
            ok: true,
            dbType: "offline",
            dbConnected: db != nil,
            storage: "sqlite",
            aiConfigured: true,
            aiModel: effectiveModel,
            aiLabel: hasGeminiKey ? "Gemini AI" : "Mèo AI Nội bộ",
            aiMode: hasGeminiKey ? "gemini" : "local-ai",
            version: "1.0.0"
        )
    }

    private func parsePathAndQuery(_ rawPath: String) -> (path: String, query: [String: String]) {
        if let components = URLComponents(string: rawPath.hasPrefix("/") ? "app://localhost\(rawPath)" : rawPath) {
            var queryDict: [String: String] = [:]
            for item in components.queryItems ?? [] {
                if let value = item.value {
                    queryDict[item.name] = value
                }
            }
            return (components.path, queryDict)
        }
        let parts = rawPath.split(separator: "?", maxSplits: 1, omittingEmptySubsequences: false)
        return (String(parts.first ?? "/"), [:])
    }

    private func extractSessionId(headers: [String: String], query: [String: String]) -> String {
        for (key, value) in headers {
            if key.caseInsensitiveCompare("X-Session-Token") == .orderedSame {
                let trimmed = value.trimmingCharacters(in: .whitespacesAndNewlines)
                if !trimmed.isEmpty { return trimmed }
            }
        }
        if let q = query["sessionId"]?.trimmingCharacters(in: .whitespacesAndNewlines), !q.isEmpty {
            return q
        }
        return "default-learner"
    }

    private func decodeJSONDictionary(_ data: Data?) -> [String: Any] {
        guard let data = data, !data.isEmpty,
              let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else {
            return [:]
        }
        return json
    }

    private static func isJSONBool(_ raw: Any?) -> Bool {
        guard let num = raw as? NSNumber else { return false }
        return type(of: num) == type(of: NSNumber(value: true))
    }

    private static func numberValue(_ raw: Any?) -> Double? {
        guard !isJSONBool(raw) else { return nil }
        if let intVal = raw as? Int { return Double(intVal) }
        if let doubleVal = raw as? Double, doubleVal.isFinite { return doubleVal }
        if let num = raw as? NSNumber {
            let d = num.doubleValue
            return d.isFinite ? d : nil
        }
        if let str = raw as? String,
           let d = Double(str.trimmingCharacters(in: .whitespacesAndNewlines)),
           d.isFinite {
            return d
        }
        return nil
    }

    private static func strictIntValue(_ raw: Any?) -> Int? {
        guard let d = numberValue(raw),
              d.rounded() == d,
              abs(d) <= 1_000_000_000 else { return nil }
        return Int(d)
    }

    private static func intValue(_ raw: Any?) -> Int? {
        guard !isJSONBool(raw) else { return nil }
        if let intVal = raw as? Int { return intVal }
        if let doubleVal = raw as? Double, doubleVal.isFinite, abs(doubleVal) <= 1_000_000_000 {
            return Int(doubleVal.rounded())
        }
        if let num = raw as? NSNumber { return num.intValue }
        if let str = raw as? String { return Int(str.trimmingCharacters(in: .whitespacesAndNewlines)) }
        return nil
    }

    private static func isoNow() -> String {
        let formatter = ISO8601DateFormatter()
        formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return formatter.string(from: Date())
    }
}
