import WebRTC
import AVFoundation
import SwiftUI

final class Media: NSObject, ObservableObject, RTCPeerConnectionDelegate {
    private let factory = RTCPeerConnectionFactory()
    private var peers = [Int:RTCPeerConnection]()
    private var waiting = [Int:[RTCIceCandidate]]()
    private var ice = [RTCIceServer]()
    private var audio: RTCAudioTrack?
    private var localVideo: RTCVideoTrack?
    private var capture: RTCCameraVideoCapturer?
    @Published var remote = [Int:RTCVideoTrack]()
    private var emit: ((Int,Object)->Void)?
    private var initiates: (Int) -> Bool = { _ in false }
    private let constraints = RTCMediaConstraints(mandatoryConstraints:nil,optionalConstraints:nil)
    @MainActor func start(camera: Bool, send:@escaping(Int,Object)->Void) async throws {
        emit = send
        let (data,_) = try await URLSession.shared.data(from:API.origin.appendingPathComponent("api/rtc-config"))
        let config = try JSONSerialization.jsonObject(with:data) as? Object
        ice = (config?["iceServers"] as? [Object] ?? []).map { server in
            RTCIceServer(urlStrings:server["urls"] as? [String] ?? [server.text("urls")], username:server.text("username"),credential:server.text("credential"))
        }
        try AVAudioSession.sharedInstance().setCategory(.playAndRecord,mode:camera ? .videoChat : .voiceChat,options:[.allowBluetoothHFP,.defaultToSpeaker])
        try AVAudioSession.sharedInstance().setActive(true)
        audio = factory.audioTrack(withTrackId:"audio")
        if camera {
            guard await AVCaptureDevice.requestAccess(for:.video),let device = RTCCameraVideoCapturer.captureDevices().first(where:{$0.position == .front}) ?? RTCCameraVideoCapturer.captureDevices().first,
                  let format = RTCCameraVideoCapturer.supportedFormats(for:device).min(by:{
                      abs(Int(CMVideoFormatDescriptionGetDimensions($0.formatDescription).width)-640) < abs(Int(CMVideoFormatDescriptionGetDimensions($1.formatDescription).width)-640)
                  }) else { throw ServiceError("A câmera está indisponível.") }
            let source = factory.videoSource()
            capture = RTCCameraVideoCapturer(delegate:source)
            localVideo = factory.videoTrack(with:source,trackId:"video")
            try await capture?.startCapture(with:device,format:format,fps:min(30,Int(format.videoSupportedFrameRateRanges.first?.maxFrameRate ?? 30)))
        }
    }
    func mute(_ value: Bool) { audio?.isEnabled = !value }
    func stop() {
        emit = nil; capture?.stopCapture(); capture = nil
        for pc in peers.values { pc.close() }
        peers.removeAll(); waiting.removeAll(); remote.removeAll(); audio = nil; localVideo = nil
    }
    private func peer(_ id:Int) -> RTCPeerConnection? {
        if let pc = peers[id] { return pc }
        let cfg = RTCConfiguration(); cfg.iceServers = ice; cfg.sdpSemantics = .unifiedPlan
        guard let pc = factory.peerConnection(with:cfg,constraints:constraints,delegate:self) else { return nil }
        peers[id] = pc
        if let audio { pc.add(audio,streamIds:["nexora"]) }
        if let localVideo { pc.add(localVideo,streamIds:["nexora"]) }
        return pc
    }
    func participants(_ ids:[Int],me:Int,offerTo:((Int)->Bool)? = nil) {
        initiates = offerTo ?? { me > $0 }
        for id in Array(peers.keys) where !ids.contains(id) { peers.removeValue(forKey:id)?.close(); remote.removeValue(forKey:id); waiting.removeValue(forKey:id) }
        for id in ids where id != me && peers[id] == nil {
            guard let pc = peer(id), initiates(id) else { continue }
            pc.offer(for:constraints) { desc,_ in if let desc { self.publish(desc,pc,id,"offer") } }
        }
    }
    private func publish(_ desc:RTCSessionDescription,_ pc:RTCPeerConnection,_ id:Int,_ kind:String) {
        pc.setLocalDescription(desc) { error in
            if error == nil { DispatchQueue.main.async { if self.peers[id] === pc { self.emit?(id,["description":["type":kind,"sdp":desc.sdp]]) } } }
        }
    }
    func signal(from id:Int,data:Object) {
        guard let pc = peer(id) else { return }
        if let d = data["description"] as? Object {
            let offer = d.text("type") == "offer"
            if offer && pc.signalingState != .stable && initiates(id) { return }
            pc.setRemoteDescription(RTCSessionDescription(type:offer ? .offer : .answer,sdp:d.text("sdp"))) { err in
                guard err == nil else { return }
                DispatchQueue.main.async {
                    for c in self.waiting.removeValue(forKey:id) ?? [] { pc.add(c) { _ in } }
                    if offer { pc.answer(for:self.constraints) { answer,_ in if let answer { self.publish(answer,pc,id,"answer") } } }
                }
            }
        } else if let c = data["candidate"] as? Object {
            let candidate = RTCIceCandidate(sdp:c.text("candidate"),sdpMLineIndex:Int32(c.number("sdpMLineIndex")),sdpMid:c["sdpMid"] as? String)
            if pc.remoteDescription == nil { waiting[id,default:[]].append(candidate) } else { pc.add(candidate) { _ in } }
        }
    }
    func peerConnection(_ pc:RTCPeerConnection,didGenerate c:RTCIceCandidate) {
        DispatchQueue.main.async {
            guard let id = self.peers.first(where:{$0.value === pc})?.key else { return }
            self.emit?(id,["candidate":["candidate":c.sdp,"sdpMid":c.sdpMid ?? "", "sdpMLineIndex":Int(c.sdpMLineIndex)]])
        }
    }
    func peerConnection(_ pc:RTCPeerConnection,didAdd receiver:RTCRtpReceiver,streams:[RTCMediaStream]) {
        DispatchQueue.main.async { if let track = receiver.track as? RTCVideoTrack,let id = self.peers.first(where:{$0.value === pc})?.key { self.remote[id] = track } }
    }
    func peerConnection(_ pc:RTCPeerConnection,didChange state:RTCSignalingState) {}
    func peerConnection(_ pc:RTCPeerConnection,didAdd stream:RTCMediaStream) {}
    func peerConnection(_ pc:RTCPeerConnection,didRemove stream:RTCMediaStream) {}
    func peerConnectionShouldNegotiate(_ pc:RTCPeerConnection) {}
    func peerConnection(_ pc:RTCPeerConnection,didChange state:RTCIceConnectionState) {}
    func peerConnection(_ pc:RTCPeerConnection,didChange state:RTCIceGatheringState) {}
    func peerConnection(_ pc:RTCPeerConnection,didRemove candidates:[RTCIceCandidate]) {}
    func peerConnection(_ pc:RTCPeerConnection,didOpen dataChannel:RTCDataChannel) {}
}
struct VideoSurface: UIViewRepresentable {
    let track: RTCVideoTrack
    func makeUIView(context:Context) -> RTCMTLVideoView { let view = RTCMTLVideoView(); track.add(view); return view }
    func updateUIView(_ uiView:RTCMTLVideoView,context:Context) {}
}
