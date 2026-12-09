import Foundation

typealias Object = [String:Any]
extension Dictionary where Key == String, Value == Any {
    func text(_ key: String) -> String { self[key] as? String ?? "" }
    func number(_ key: String) -> Int { self[key] as? Int ?? 0 }
    func object(_ key: String) -> Object { self[key] as? Object ?? [:] }
    var displayName: String { text("name").isEmpty ? text("username") : text("name") }
}

struct ServiceError: LocalizedError {
    let errorDescription: String?
    let status: Int
    init(_ message: String, _ status: Int = 0) { errorDescription = message; self.status = status }
}
enum API {
    static let origin = URL(string:"https://nexorachat.cloud")!
    @discardableResult static func rpc(_ method: String, _ input: Object = [:], post: Bool = false) async throws -> Any {
        let payload = try JSONSerialization.data(withJSONObject:["json":input])
        var parts = URLComponents(url:origin.appendingPathComponent("api/trpc/" + method),resolvingAgainstBaseURL:false)!
        if !post { parts.queryItems = [URLQueryItem(name:"input",value:String(decoding:payload,as:UTF8.self))] }
        var request = URLRequest(url:parts.url!)
        request.cachePolicy = .reloadIgnoringLocalCacheData
        if post {
            request.httpMethod = "POST"; request.httpBody = payload
            request.setValue("application/json",forHTTPHeaderField:"Content-Type")
            request.setValue(origin.absoluteString,forHTTPHeaderField:"Origin")
        }
        let (data,response) = try await URLSession.shared.data(for:request)
        let result = try JSONSerialization.jsonObject(with:data) as? Object ?? [:]
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        guard (200..<300).contains(status), let value = result.object("result").object("data")["json"] else {
            let message = result.object("error").object("json").text("message")
            throw ServiceError(message.isEmpty ? "O servidor não conseguiu concluir o pedido." : message,status)
        }
        return value
    }
}
struct Room: Identifiable, Hashable {
    let id: Int
    let name: String
    let channel: Bool
    var threadID: Int? = nil
    var group = false
    var voice = false
    var postID: Int? = nil
    var stage = false
    var key: String { channel ? "channelId" : "conversationId" }
    var input: Object { [key:id] }
}
