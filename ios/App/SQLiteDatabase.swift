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

struct UserSettingsDTO: Codable {
    var displayName: String
    var learningGoal: String
    var onboardingCompleted: Bool
    var serverBaseUrl: String
    var customGeminiKey: String
    var geminiModel: String
    var syncEnabled: Bool

    static var `default`: UserSettingsDTO {
        UserSettingsDTO(
            displayName: "Kỹ Sư Tập Sự",
            learningGoal: "basics",
            onboardingCompleted: false,
            serverBaseUrl: "",
            customGeminiKey: "",
            geminiModel: "gemini-2.5-flash",
            syncEnabled: false
        )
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

struct PersistedProgressDTO: Codable {
    var completedLessonIds: [String]
    var bookmarkedLessonIds: [String]
    var checkedWiresByLesson: [String: [String]]
    var passedCheckpointIds: [String]
    var streakDays: Int
    var quizzesCompleted: Int
    var quizHistory: [QuizAttemptDTO]
    var labRuns: [LabRunRecordDTO]
    var unlockedAchievementIds: [String]
    var settings: UserSettingsDTO
    var updatedAt: String

    static func fresh(preservingSettings existing: UserSettingsDTO? = nil, updatedAt: String) -> PersistedProgressDTO {
        PersistedProgressDTO(
            completedLessonIds: [],
            bookmarkedLessonIds: [],
            checkedWiresByLesson: [:],
            passedCheckpointIds: [],
            streakDays: 0,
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
                let attempt = QuizAttemptDTO(
                    id: (jsonBody["id"] as? String) ?? "quiz-\(UUID().uuidString.prefix(8))",
                    mode: (jsonBody["mode"] as? String) ?? "daily",
                    topic: (jsonBody["topic"] as? String) ?? "Tổng hợp",
                    score: Self.intValue(jsonBody["score"]) ?? 0,
                    total: max(Self.intValue(jsonBody["total"]) ?? 1, 1),
                    durationSeconds: Self.intValue(jsonBody["durationSeconds"]) ?? 0,
                    createdAt: (jsonBody["createdAt"] as? String) ?? Self.isoNow()
                )
                progress.streakDays = Self.computeNextStreakDays(current: progress, attemptIso: attempt.createdAt)
                progress.quizHistory.insert(attempt, at: 0)
                if progress.quizHistory.count > 50 {
                    progress.quizHistory = Array(progress.quizHistory.prefix(50))
                }
                progress.quizzesCompleted += 1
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
                progress.labRuns.insert(run, at: 0)
                if progress.labRuns.count > 50 {
                    progress.labRuns = Array(progress.labRuns.prefix(50))
                }
                if progress.streakDays < 1 {
                    progress.streakDays = 1
                }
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
        guard let data = jsonString.data(using: .utf8) else { return nil }
        return try? JSONDecoder().decode(PersistedProgressDTO.self, from: data)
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

        if !completedSet.isEmpty || !progress.labRuns.isEmpty || !progress.passedCheckpointIds.isEmpty {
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
        if progress.streakDays >= 7 {
            unlocked.append("streak-7")
        }

        return unlocked
    }

    private static func computeNextStreakDays(current: PersistedProgressDTO, attemptIso: String) -> Int {
        if current.streakDays <= 0 {
            return 1
        }
        guard let prev = current.quizHistory.first else {
            return current.streakDays
        }
        let prevDayStr = String(prev.createdAt.prefix(10))
        let nextDayStr = String(attemptIso.prefix(10))
        let df = DateFormatter()
        df.locale = Locale(identifier: "en_US_POSIX")
        df.timeZone = TimeZone(secondsFromGMT: 0)
        df.dateFormat = "yyyy-MM-dd"
        guard let prevDate = df.date(from: prevDayStr),
              let nextDate = df.date(from: nextDayStr) else {
            return current.streakDays
        }
        let diffDays = Int(round(nextDate.timeIntervalSince(prevDate) / 86_400.0))
        if diffDays == 1 {
            return current.streakDays + 1
        }
        if diffDays > 1 {
            return 1
        }
        return current.streakDays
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

    // MARK: - AI Handlers (Gemini REST + Offline Vietnamese Fallbacks)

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
        let apiKeyOverride = Self.sanitizeApiKey(body["apiKey"] as? String)
        let modelOverride = (body["model"] as? String)?.trimmingCharacters(in: .whitespacesAndNewlines)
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

            let savedKey = Self.sanitizeApiKey(progress.settings.customGeminiKey)
            let effectiveKey = !apiKeyOverride.isEmpty ? apiKeyOverride : savedKey
            let effectiveModel = (modelOverride?.isEmpty == false)
                ? modelOverride!
                : (progress.settings.geminiModel.isEmpty ? "gemini-2.5-flash" : progress.settings.geminiModel)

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
                let offlineReply = Self.offlineCatReply(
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
                    let fallback = Self.offlineCatReply(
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
        let apiKeyOverride = Self.sanitizeApiKey(body["apiKey"] as? String)
        let modelOverride = (body["model"] as? String)?.trimmingCharacters(in: .whitespacesAndNewlines)

        dbQueue.async {
            let progress = self.loadOrCreateProgress(sessionId: sessionId)
            let savedKey = Self.sanitizeApiKey(progress.settings.customGeminiKey)
            let effectiveKey = !apiKeyOverride.isEmpty ? apiKeyOverride : savedKey
            let effectiveModel = (modelOverride?.isEmpty == false)
                ? modelOverride!
                : (progress.settings.geminiModel.isEmpty ? "gemini-2.5-flash" : progress.settings.geminiModel)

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
        let apiKeyOverride = Self.sanitizeApiKey(body["apiKey"] as? String)
        let modelOverride = (body["model"] as? String)?.trimmingCharacters(in: .whitespacesAndNewlines)

        guard !code.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else {
            completion(.error("Thiếu mã nguồn cần giải thích.", statusCode: 400))
            return
        }

        dbQueue.async {
            let progress = self.loadOrCreateProgress(sessionId: sessionId)
            let savedKey = Self.sanitizeApiKey(progress.settings.customGeminiKey)
            let effectiveKey = !apiKeyOverride.isEmpty ? apiKeyOverride : savedKey
            let effectiveModel = (modelOverride?.isEmpty == false)
                ? modelOverride!
                : (progress.settings.geminiModel.isEmpty ? "gemini-2.5-flash" : progress.settings.geminiModel)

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

    // MARK: - Offline Deterministic Knowledge Fallbacks

    private static func offlineCatReply(
        query: String,
        route: String,
        lessonTitle: String?,
        selectedPin: String?
    ) -> String {
        let q = query.lowercased()

        if q.contains("flash") || q.contains("gpio6") || q.contains("gpio7") || q.contains("gpio8")
            || q.contains("gpio9") || q.contains("gpio10") || q.contains("gpio11") {
            return "Meow! Tuyệt đối TRÁNH dùng GPIO6–GPIO11 (CLK, SD0, SD1, SD2, SD3, CMD) vì chúng nối trực tiếp vào chip SPI Flash nội. Đụng vào sẽ làm ESP32 treo hoặc reset liên tục!"
        }
        if q.contains("adc") || q.contains("analog") || q.contains("biến trở") {
            return "Meow! Hãy luôn chọn ADC1 (GPIO32–GPIO39) cho cảm biến analog vì ADC2 bị xung đột khi ESP32 bật Wi-Fi. Giá trị đọc 12-bit nằm trong khoảng 0–4095 tương ứng 0–3.3V."
        }
        if q.contains("dac") || q.contains("gpio25") || q.contains("gpio26") {
            return "Meow! ESP32 có 2 kênh DAC thật 8-bit nằm ở GPIO25 và GPIO26, xuất điện áp tương tự 0–3.3V bằng hàm dacWrite(pin, value)."
        }
        if q.contains("touch") || q.contains("cảm ứng") {
            return "Meow! ESP32 hỗ trợ 10 chân cảm ứng điện dung (như GPIO4, GPIO13, GPIO14, GPIO15, GPIO27, GPIO32, GPIO33) đọc bằng touchRead(pin)."
        }
        if q.contains("strapping") || q.contains("boot") || q.contains("gpio12") || q.contains("gpio0") || q.contains("gpio15") {
            return "Meow! Các Strapping pin gồm GPIO0, GPIO2, GPIO5, GPIO12, GPIO15 quyết định chế độ boot và điện áp Flash lúc cấp nguồn. Đặc biệt GPIO12 không được bị kéo HIGH khi khởi động!"
        }
        if q.contains("pwm") || q.contains("ledc") || q.contains("servo") {
            return "Meow! Trên ESP32 Core 3.x, dùng ledcAttach(pin, freq, resolution) ở setup() và ledcWrite(pin, duty) trong loop(). Đèn LED thường chạy 5000 Hz (8-bit), còn Servo SG90 cần đúng 50 Hz (chu kỳ 20 ms)."
        }
        if q.contains("i2c") || q.contains("oled") || q.contains("21") || q.contains("22") || q.contains("0x3c") {
            return "Meow! Bus I2C mặc định dùng GPIO21 (SDA) và GPIO22 (SCL) với Wire.begin(21, 22). OLED SSD1306 thường dùng địa chỉ 0x3C và nguồn 3.3V."
        }
        if q.contains("spi") || q.contains("vspi") {
            return "Meow! Bus VSPI mặc định trên ESP32 gồm SCK=GPIO18, MISO=GPIO19, MOSI=GPIO23 và CS=GPIO5."
        }
        if q.contains("uart") || q.contains("serial2") || q.contains("16") || q.contains("17") {
            return "Meow! Hãy dùng UART2 (RX2=GPIO16, TX2=GPIO17) với Serial2.begin(9600, SERIAL_8N1, 16, 17) để tránh đụng UART0 (GPIO1/3) đang nạp code và in Serial Monitor."
        }
        if q.contains("dht") || q.contains("nhiệt") || q.contains("độ ẩm") {
            return "Meow! Nối chân DATA của DHT22 vào GPIO4, cấp nguồn 3.3V và gắn thêm trở kéo lên 10kΩ lên 3.3V nếu dùng cảm biến 4 chân trần. Nhớ đọc cách nhau tối thiểu 2000 ms."
        }
        if q.contains("34") || q.contains("35") || q.contains("36") || q.contains("39") || q.contains("pullup") {
            return "Meow! GPIO34, GPIO35, GPIO36 (VP) và GPIO39 (VN) là nhóm Input-only: không xuất được OUTPUT và không có trở kéo nội INPUT_PULLUP/INPUT_PULLDOWN."
        }
        if q.contains("wifi") || q.contains("mqtt") || q.contains("webserver") {
            return "Meow! ESP32 chỉ hỗ trợ Wi-Fi 2.4 GHz (không bắt sóng 5 GHz). Cấp nguồn USB ổn định ≥ 500mA để tránh brownout khi phát Wi-Fi và gọi client.loop() thường xuyên khi dùng MQTT."
        }
        if q.contains("3.3") || q.contains("5v") || q.contains("cháy") || q.contains("điện trở") {
            return "Meow! Toàn bộ GPIO của ESP32 chạy ở mức logic 3.3V. Tuyệt đối không cấp 5V trực tiếp vào chân tín hiệu; hãy dùng mạch chia áp hoặc module chuyển mức 5V↔3.3V."
        }

        if let pin = selectedPin, !pin.isEmpty {
            return "Meow! Bạn đang xem chân \(pin). Nhớ kiểm tra mức logic 3.3V và tránh xung đột Strapping/Flash trước khi đấu dây thực tế nhé!"
        }
        if let lessonTitle = lessonTitle, !lessonTitle.isEmpty {
            return "Meow! Với bài \"\(lessonTitle)\", bạn hãy thử thay đổi thông số trong bộ mô phỏng và kiểm tra kỹ bảng đấu dây 3.3V – GND nhé!"
        }
        if route == "pinout" {
            return "Meow! Chạm trực tiếp vào từng chân trên sơ đồ 38 chân ESP32-DevKitC V1 để xem vai trò ADC, PWM, I2C và cảnh báo an toàn."
        }
        return "Meow! Mình đang chạy chế độ ngoại tuyến (SQLite cục bộ). Bạn có thể hỏi về GPIO 3.3V, ADC1 vs ADC2, LEDC PWM, I2C, SPI, UART2, DHT22, Strapping pin hoặc nhập Gemini API Key trong Hồ sơ để bật AI trực tuyến!"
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

        if lower.contains("ledcattach") || lower.contains("ledcwrite") {
            insights.append("• **LEDC PWM (ESP32 Core 3.x)**: Dùng `ledcAttach(pin, freq, resolution)` để gán kênh PWM phần cứng và `ledcWrite(pin, duty)` để điều chỉnh độ rộng xung.")
        }
        if lower.contains("analogread") {
            insights.append("• **ADC 12-bit**: `analogRead()` trả giá trị 0–4095 (0–3.3V). Hãy đảm bảo dùng chân thuộc **ADC1 (GPIO32–39)** nếu có bật Wi-Fi.")
        }
        if lower.contains("wire.begin") {
            insights.append("• **Bus I2C**: `Wire.begin(21, 22)` khởi tạo giao tiếp 2 dây với SDA=GPIO21, SCL=GPIO22 ở mức 3.3V.")
        }
        if lower.contains("dht") {
            insights.append("• **Cảm biến DHT22**: Giao thức 1-Wire yêu cầu chu kỳ đọc ≥ 2000 ms và điện trở kéo lên 10kΩ từ DATA lên 3.3V.")
        }
        if lower.contains("wifi.begin") || lower.contains("pubsubclient") || lower.contains("webserver") {
            insights.append("• **Kết nối mạng Wi-Fi 2.4 GHz**: Cần nguồn USB đủ dòng (≥ 500mA) để tránh sụt áp khi phát sóng RF.")
        }
        if lower.contains("serial.begin") {
            insights.append("• **Serial Monitor**: Khởi tạo UART0 ở baudrate (thường 115200 bps) để quan sát log debug.")
        }
        if lower.contains("pinmode") || lower.contains("digitalwrite") || lower.contains("digitalread") {
            insights.append("• **GPIO số 3.3V**: `pinMode` cấu hình chiều vào/ra; tránh gán `OUTPUT` hoặc `INPUT_PULLUP` cho GPIO34–39 (chỉ nhận ngõ vào).")
        }

        if lower.contains(" 6") || lower.contains(" 7") || lower.contains(" 8") || lower.contains(" 9") || lower.contains(" 10") || lower.contains(" 11") {
            insights.append("⚠️ **Cảnh báo Flash pin**: Kiểm tra lại nếu code chạm vào GPIO6–GPIO11 vì đây là chân SPI Flash nội.")
        }
        if lower.contains(" 12") {
            insights.append("⚠️ **Lưu ý Strapping pin**: GPIO12 không nên bị kéo lên HIGH lúc cấp nguồn để tránh lỗi boot Flash.")
        }

        if insights.isEmpty {
            insights.append("• Đoạn mã cấu hình các chân ngoại vi ESP32 ở mức logic **3.3V** và thực thi vòng lặp chính `loop()`.")
        }

        return """
        Meow! Phân tích ngoại tuyến cho câu hỏi "\(question)":

        \(insights.joined(separator: "\n"))

        💡 Mẹo: Để nhận phân tích AI chuyên sâu hơn từng dòng, bạn có thể nhập **Gemini API Key** trong phần Hồ sơ & Cài đặt!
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

    private static func sanitizeApiKey(_ raw: String?) -> String {
        guard let trimmed = raw?.trimmingCharacters(in: .whitespacesAndNewlines),
              !trimmed.isEmpty,
              trimmed != "MY_GEMINI_API_KEY" else {
            return ""
        }
        return trimmed
    }

    private func buildHealth(settings: UserSettingsDTO) -> ServerHealthDTO {
        let hasKey = !Self.sanitizeApiKey(settings.customGeminiKey).isEmpty
        return ServerHealthDTO(
            ok: true,
            dbType: "offline",
            dbConnected: db != nil,
            storage: "sqlite",
            aiConfigured: hasKey,
            aiModel: settings.geminiModel.isEmpty ? "gemini-2.5-flash" : settings.geminiModel,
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

    private static func intValue(_ raw: Any?) -> Int? {
        if let intVal = raw as? Int { return intVal }
        if let doubleVal = raw as? Double { return Int(doubleVal) }
        if let num = raw as? NSNumber { return num.intValue }
        if let str = raw as? String { return Int(str) }
        return nil
    }

    private static func isoNow() -> String {
        let formatter = ISO8601DateFormatter()
        formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return formatter.string(from: Date())
    }
}
