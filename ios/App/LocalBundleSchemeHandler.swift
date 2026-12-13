import Foundation
import WebKit

final class LocalBundleSchemeHandler: NSObject, WKURLSchemeHandler {
    private let lock = NSLock()
    private var activeTasks = Set<ObjectIdentifier>()

    func webView(_ webView: WKWebView, start urlSchemeTask: WKURLSchemeTask) {
        let taskId = ObjectIdentifier(urlSchemeTask)
        lock.lock()
        activeTasks.insert(taskId)
        lock.unlock()

        guard let url = urlSchemeTask.request.url else {
            finishWithError(urlSchemeTask, taskId: taskId, code: 400, message: "Invalid URL")
            return
        }

        let path = url.path
        if path == "/api" || path.hasPrefix("/api/") {
            let method = urlSchemeTask.request.httpMethod ?? "GET"
            let headers = urlSchemeTask.request.allHTTPHeaderFields ?? [:]
            let bodyData = readRequestBody(urlSchemeTask.request)
            let fullPath = path + (url.query.map { "?\($0)" } ?? "")

            SQLiteDatabase.shared.handleRequest(
                method: method,
                path: fullPath,
                headers: headers,
                body: bodyData
            ) { [weak self] response in
                guard let self = self else { return }
                self.finish(
                    urlSchemeTask,
                    taskId: taskId,
                    url: url,
                    statusCode: response.statusCode,
                    headers: response.headers,
                    data: response.body
                )
            }
            return
        }

        serveBundleFile(urlSchemeTask: urlSchemeTask, taskId: taskId, url: url)
    }

    func webView(_ webView: WKWebView, stop urlSchemeTask: WKURLSchemeTask) {
        let taskId = ObjectIdentifier(urlSchemeTask)
        lock.lock()
        activeTasks.remove(taskId)
        lock.unlock()
    }

    // MARK: - Static WebBundle File Serving

    private func serveBundleFile(urlSchemeTask: WKURLSchemeTask, taskId: ObjectIdentifier, url: URL) {
        guard let webBundleRoot = Bundle.main.url(forResource: "WebBundle", withExtension: nil)
                ?? Bundle.main.resourceURL?.appendingPathComponent("WebBundle", isDirectory: true) else {
            finishWithError(urlSchemeTask, taskId: taskId, code: 500, message: "WebBundle directory missing")
            return
        }

        let rootStandardized = webBundleRoot.standardizedFileURL
        var relativePath = url.path
        if relativePath.hasPrefix("/") {
            relativePath.removeFirst()
        }
        if relativePath.isEmpty {
            relativePath = "index.html"
        }

        var targetURL = rootStandardized.appendingPathComponent(relativePath).standardizedFileURL
        guard targetURL.path.hasPrefix(rootStandardized.path) else {
            finishWithError(urlSchemeTask, taskId: taskId, code: 403, message: "Forbidden")
            return
        }

        let fm = FileManager.default
        var isDirectory: ObjCBool = false
        let exists = fm.fileExists(atPath: targetURL.path, isDirectory: &isDirectory)

        if !exists || isDirectory.boolValue {
            if isDirectory.boolValue {
                let dirIndex = targetURL.appendingPathComponent("index.html")
                if fm.fileExists(atPath: dirIndex.path) {
                    targetURL = dirIndex
                }
            }
            if !fm.fileExists(atPath: targetURL.path) || isDirectory.boolValue {
                // SPA route fallback for paths without explicit file extension
                if targetURL.pathExtension.isEmpty {
                    let spaFallback = rootStandardized.appendingPathComponent("index.html")
                    if fm.fileExists(atPath: spaFallback.path) {
                        targetURL = spaFallback
                    } else {
                        finishWithError(urlSchemeTask, taskId: taskId, code: 404, message: "index.html not found")
                        return
                    }
                } else {
                    finishWithError(urlSchemeTask, taskId: taskId, code: 404, message: "Asset not found: \(relativePath)")
                    return
                }
            }
        }

        do {
            let data = try Data(contentsOf: targetURL)
            let mime = mimeType(for: targetURL.pathExtension)
            var headers: [String: String] = [
                "Content-Type": mime,
                "Content-Length": "\(data.count)",
                "Access-Control-Allow-Origin": "*"
            ]
            if targetURL.pathExtension.lowercased() == "html" {
                headers["Cache-Control"] = "no-cache"
            } else {
                headers["Cache-Control"] = "public, max-age=86400"
            }

            finish(
                urlSchemeTask,
                taskId: taskId,
                url: url,
                statusCode: 200,
                headers: headers,
                data: data
            )
        } catch {
            finishWithError(urlSchemeTask, taskId: taskId, code: 500, message: error.localizedDescription)
        }
    }

    // MARK: - Task Completion Helpers

    private func consumeActiveTask(_ taskId: ObjectIdentifier) -> Bool {
        lock.lock()
        defer { lock.unlock() }
        return activeTasks.remove(taskId) != nil
    }

    private func finish(
        _ task: WKURLSchemeTask,
        taskId: ObjectIdentifier,
        url: URL,
        statusCode: Int,
        headers: [String: String],
        data: Data
    ) {
        DispatchQueue.main.async {
            guard self.consumeActiveTask(taskId) else { return }
            guard let response = HTTPURLResponse(
                url: url,
                statusCode: statusCode,
                httpVersion: "HTTP/1.1",
                headerFields: headers
            ) else {
                task.didFailWithError(URLError(.cannotParseResponse))
                return
            }
            task.didReceive(response)
            task.didReceive(data)
            task.didFinish()
        }
    }

    private func finishWithError(
        _ task: WKURLSchemeTask,
        taskId: ObjectIdentifier,
        code: Int,
        message: String
    ) {
        guard let url = task.request.url else {
            DispatchQueue.main.async {
                guard self.consumeActiveTask(taskId) else { return }
                task.didFailWithError(URLError(.badURL))
            }
            return
        }
        let body = Data(message.utf8)
        finish(
            task,
            taskId: taskId,
            url: url,
            statusCode: code,
            headers: [
                "Content-Type": "text/plain; charset=utf-8",
                "Content-Length": "\(body.count)"
            ],
            data: body
        )
    }

    private func readRequestBody(_ request: URLRequest) -> Data? {
        if let body = request.httpBody {
            return body
        }
        guard let stream = request.httpBodyStream else {
            return nil
        }
        stream.open()
        defer { stream.close() }
        var data = Data()
        let bufferSize = 4096
        let buffer = UnsafeMutablePointer<UInt8>.allocate(capacity: bufferSize)
        defer { buffer.deallocate() }
        while stream.hasBytesAvailable {
            let readCount = stream.read(buffer, maxLength: bufferSize)
            if readCount > 0 {
                data.append(buffer, count: readCount)
            } else {
                break
            }
        }
        return data.isEmpty ? nil : data
    }

    private func mimeType(for fileExtension: String) -> String {
        switch fileExtension.lowercased() {
        case "html", "htm":
            return "text/html; charset=utf-8"
        case "js", "mjs":
            return "application/javascript; charset=utf-8"
        case "css":
            return "text/css; charset=utf-8"
        case "json", "map":
            return "application/json; charset=utf-8"
        case "svg":
            return "image/svg+xml"
        case "png":
            return "image/png"
        case "jpg", "jpeg":
            return "image/jpeg"
        case "webp":
            return "image/webp"
        case "gif":
            return "image/gif"
        case "ico":
            return "image/x-icon"
        case "woff2":
            return "font/woff2"
        case "woff":
            return "font/woff"
        case "ttf":
            return "font/ttf"
        case "txt":
            return "text/plain; charset=utf-8"
        default:
            return "application/octet-stream"
        }
    }
}
