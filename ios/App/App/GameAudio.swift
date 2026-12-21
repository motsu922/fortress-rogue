import AVFoundation
import AudioToolbox
import Capacitor
import UIKit

final class GameViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        super.capacitorDidLoad()
        bridge?.registerPluginInstance(GameAudioPlugin())
    }
}

private typealias Options = [String: Any]
private extension Dictionary where Key == String, Value == Any {
    func number(_ key: String, _ fallback: Double = 0) -> Double {
        (self[key] as? NSNumber)?.doubleValue ?? fallback
    }
}

@objc(GameAudioPlugin)
public final class GameAudioPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "GameAudioPlugin"
    public let jsName = "GameAudio"
    public let pluginMethods: [CAPPluginMethod] = [CAPPluginMethod(name: "submit", returnType: CAPPluginReturnPromise)]
    private let sound = SoundStage()

    @objc func submit(_ call: CAPPluginCall) {
        guard let batch = call.getArray("commands") as? [Options] else {
            call.reject("Invalid audio commands")
            return
        }
        sound.submit(batch)
        call.resolve()
    }
}

// デコード、音の予約、割り込み処理はすべてこの直列キューで行う。
// WebView や描画のフレーム更新から独立させ、再生中にノードを付け替えない。
private final class SoundStage {
    private let queue = DispatchQueue(label: "jp.motsu.audio", qos: .userInitiated)
    private var graph: AudioGraph?
    private var enabled = false
    private var active = true
    private var interrupted = false
    private var effects = true
    private var music = true
    private var song: Options?
    private var observers = [NSObjectProtocol]()
    private var lastBass = [String: Double]()
    private var preload = [String]()
    private func prepareNext() {
        queue.async { [weak self] in
            guard let stage = self, !stage.preload.isEmpty else { return }
            _ = stage.sample(stage.preload.removeFirst())
            if !stage.preload.isEmpty { stage.prepareNext() }
        }
    }

    private var samples = [String: AVAudioPCMBuffer]()
    private let tones = NSCache<NSString, AVAudioPCMBuffer>()
    private var heads = [String: AVAudioFramePosition]()

    init() {
        tones.totalCostLimit = 12 * 1024 * 1024
        watch(UIApplication.willResignActiveNotification) { stage, _ in
            stage.active = false
            stage.pause()
        }
        watch(UIApplication.didBecomeActiveNotification) { stage, _ in
            stage.active = true
            stage.interrupted = false
            stage.start()
        }
        watch(AVAudioSession.interruptionNotification) { stage, note in
            let kind = note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt
            stage.interrupted = kind == AVAudioSession.InterruptionType.began.rawValue
            if stage.interrupted { stage.pause() } else { stage.start() }
        }
        watch(AVAudioSession.mediaServicesWereResetNotification) { stage, _ in
            stage.graph = nil
            stage.start()
        }
        watch(.AVAudioEngineConfigurationChange) { stage, note in
            guard let engine = note.object as? AVAudioEngine, engine === stage.graph?.engine else { return }
            stage.graph = nil
            stage.start()
        }
        watch(AVAudioSession.routeChangeNotification) { stage, _ in stage.start() }
    }

    deinit {
        for observer in observers { NotificationCenter.default.removeObserver(observer) }
    }

    private func watch(_ name: Notification.Name, _ action: @escaping (SoundStage, Notification) -> Void) {
        let token = NotificationCenter.default.addObserver(forName: name, object: nil, queue: nil) { [weak self] note in
            self?.queue.async { [weak self] in
                if let stage = self { action(stage, note) }
            }
        }
        observers.append(token)
    }

    private func pause() {
        graph?.stopEffects()
        graph?.engine.pause()
    }

    private func start() {
        guard enabled, active, !interrupted, graph?.engine.isRunning != true else { return }
        do {
            let session = AVAudioSession.sharedInstance()
            try session.setCategory(.ambient, mode: .default)
            try? session.setPreferredSampleRate(48000)
            try? session.setPreferredIOBufferDuration(0.025)
            try session.setActive(true)
            let fresh = graph == nil
            let output = graph ?? AudioGraph(queue: queue)
            graph = output
            output.settings(effects, music)
            try output.engine.start()
            if fresh, let song = song { playMusic(song) }
        } catch {
            graph = nil
            NSLog("GameAudio start: %@", error.localizedDescription)
        }
    }

    func submit(_ batch: [Options]) {
        queue.async { [self] in
            var base: Double?
            let alert = batch.contains { ($0["id"] as? String) == "summon_alert" && ($0["op"] as? String) == "sample" }
            if alert { _ = sample("summon_alert") }
            for command in batch {
                let id = command["id"] as? String ?? ""
                switch command["op"] as? String {
                case "settings":
                    effects = command["sfx"] as? Bool ?? true
                    music = command["bgm"] as? Bool ?? true
                    graph?.settings(effects, music)
                case "resume":
                    enabled = true
                    start()
                case "suspend":
                    enabled = false
                    pause()
                case "prepare":
                    // 1回ずつキューの末尾に戻して、入力と曲の開始を優先する。
                    if samples[id] == nil && !preload.contains(id) {
                        preload.append(id)
                        if preload.count == 1 { prepareNext() }
                    }
                case "prepareMusic":
                    if let info = command["song"] as? Options { _ = openMusic(info) }
                case "stopMusic":
                    song = nil
                    graph?.stopMusic()
                case "stopJingle":
                    graph?.stopJingle()
                case "music":
                    guard let info = command["song"] as? Options else { continue }
                    start()
                    if info["once"] as? Bool != true {
                        song = info
                        if graph?.engine.isRunning != true { graph = nil }
                    }
                    if graph?.engine.isRunning == true { playMusic(info) }
                default:
                    guard effects, enabled, active, !interrupted else { continue }
                    start()
                    guard let output = graph, output.engine.isRunning else { continue }
                    // 先バレの2音は最初の音にも予約時間を確保し、正確に0.2秒ずらす。
                    if base == nil { base = PCM.now + (alert ? 0.035 : 0) }
                    let at = (base ?? 0) + command.number("delay")
                    let gain = Float(command.number("gain"))
                    switch command["op"] as? String {
                    case "sample":
                        if let buffer = sample(id) {
                            output.play(buffer, at, gain, Float(command.number("rate", 1)))
                        }
                        bass(command, id, at, output)
                    case "charge":
                        let power = command.number("power", -1)
                        if power < 0 { output.endCharge() }
                        else if let buffer = sample("charge") {
                            if output.charge(buffer, gain, Float(power)) { bass(command, "charge", at, output) }
                        }
                    case "synth":
                        tone(command["shape"] as? String ?? "sine", command.number("from"), command.number("to"),
                             command.number("duration"), command.number("q"), at, gain, output)
                    default: break
                    }
                }
            }
        }
    }

    private func bass(_ command: Options, _ id: String, _ at: Double, _ output: AudioGraph) {
        guard let cue = command["bass"] as? [NSNumber], cue.count >= 4,
              abs(at - (lastBass[id] ?? -1)) >= 0.045 else { return }
        lastBass[id] = at
        let duration = cue[2].doubleValue
        let gain = cue[3].floatValue * Float(command.number("volume", 1))
        tone("bass", cue[0].doubleValue, cue[1].doubleValue, duration, 0, at, gain, output)
        if cue.count > 4 {
            let tail = cue[4].doubleValue
            tone("bass", tail, tail, duration * 0.88, 0, at + duration * 0.42, gain * 0.62, output)
        }
    }

    private func tone(_ shape: String, _ from: Double, _ to: Double, _ duration: Double,
                      _ q: Double, _ at: Double, _ gain: Float, _ output: AudioGraph) {
        let key = "\(shape)/\(from)/\(to)/\(duration)/\(q)" as NSString
        if let buffer = tones.object(forKey: key) {
            output.play(buffer, at, gain)
        } else if let buffer = PCM.synth(shape, from, to, duration, q) {
            tones.setObject(buffer, forKey: key, cost: Int(buffer.frameLength) * 8)
            output.play(buffer, at, gain)
        }
    }

    private func file(_ id: String, effect: Bool) -> AVAudioFile? {
        guard !id.isEmpty, id.allSatisfy({ $0.isLetter || $0.isNumber || $0 == "_" }),
              let url = Bundle.main.url(forResource: (effect ? "sfx_" : "bgm_") + id,
                  withExtension: "mp3", subdirectory: effect ? "public/audio/sfx" : "public/audio") else { return nil }
        return try? AVAudioFile(forReading: url)
    }

    private func sample(_ id: String) -> AVAudioPCMBuffer? {
        if let buffer = samples[id] { return buffer }
        guard let input = file(id, effect: true), let buffer = PCM.read(input) else { return nil }
        samples[id] = buffer
        return buffer
    }

    // 長い曲はファイルから再生する。MP3先頭の余白だけを測り、全曲のPCMは保持しない。
    private func openMusic(_ info: Options) -> (AVAudioFile, AVAudioFramePosition)? {
        guard let id = info["id"] as? String, let input = file(id, effect: false),
              input.processingFormat.sampleRate == PCM.format.sampleRate,
              input.processingFormat.channelCount == 2 else { return nil }
        if let head = heads[id] { return (input, head) }
        guard let probe = AVAudioPCMBuffer(pcmFormat: input.processingFormat, frameCapacity: 44100),
              (try? input.read(into: probe)) != nil, let data = probe.floatChannelData else { return nil }
        let first = (0..<Int(probe.frameLength)).first { abs(data[0][$0]) > 300.0 / 32768 } ?? 0
        let head = max(0, Int64(first) - Int64(info.number("lead")))
        heads[id] = head
        return (input, head)
    }

    private func playMusic(_ info: Options) {
        guard let (input, head) = openMusic(info) else { return }
        let once = info["once"] as? Bool == true
        let loop = head + Int64(info.number("start"))
        let end = min(input.length, loop + Int64(info.number("samples")))
        guard head <= loop, loop < end else { return }
        graph?.playMusic(input, head, loop, end, Float(info.number("vol", once ? 1 : 1.5)), once)
    }
}

private final class Voice {
    let node = AVAudioPlayerNode()
    let speed = AVAudioUnitVarispeed()
    var until = 0.0
    var revision = 0
}

private final class AudioGraph {
    let engine = AVAudioEngine()
    private let effects = AVAudioMixerNode()
    private let music = AVAudioMixerNode()
    private let voices = (0..<24).map { _ in Voice() }
    private let bow = Voice()
    private var charging = false
    private let tracks = [Voice(), Voice()]
    private var current = 0
    private let jingle = Voice()
    private let control: DispatchQueue

    init(queue: DispatchQueue) {
        control = queue
        let mix = AVAudioMixerNode()
        let eq = AVAudioUnitEQ(numberOfBands: 2)
        eq.bands[0].filterType = .highPass
        eq.bands[0].frequency = 36
        eq.bands[1].filterType = .lowShelf
        eq.bands[1].frequency = 235
        eq.bands[1].gain = 3.5
        for band in eq.bands { band.bypass = false }
        let limiter = AVAudioUnitEffect(audioComponentDescription: AudioComponentDescription(
            componentType: kAudioUnitType_Effect, componentSubType: kAudioUnitSubType_PeakLimiter,
            componentManufacturer: kAudioUnitManufacturer_Apple, componentFlags: 0, componentFlagsMask: 0))
        for node in [effects, music, mix, eq, limiter] as [AVAudioNode] { engine.attach(node) }
        let format = PCM.format
        for voice in voices + [bow] {
            engine.attach(voice.node)
            engine.attach(voice.speed)
            engine.connect(voice.node, to: voice.speed, format: format)
            engine.connect(voice.speed, to: effects, format: format)
        }
        for track in tracks + [jingle] {
            engine.attach(track.node)
            engine.connect(track.node, to: music, format: format)
        }
        engine.connect(effects, to: eq, format: format)
        engine.connect(eq, to: mix, format: format)
        engine.connect(music, to: mix, format: format)
        mix.outputVolume = 0.8
        engine.connect(mix, to: limiter, format: format)
        engine.connect(limiter, to: engine.mainMixerNode, format: format)
        engine.prepare()
    }

    func settings(_ sfx: Bool, _ bgm: Bool) {
        effects.outputVolume = sfx ? 1 : 0
        music.outputVolume = bgm ? 0.32 : 0
        if !sfx { stopEffects() }
    }

    func stopEffects() {
        for voice in voices {
            voice.node.stop()
            voice.until = 0
        }
        bow.revision += 1
        bow.node.stop()
        charging = false
    }

    // 全部埋まった場合は再生途中の音を切らない。
    func play(_ buffer: AVAudioPCMBuffer, _ at: Double, _ gain: Float, _ rate: Float = 1) {
        let now = PCM.now
        guard let voice = voices.first(where: { $0.until <= now }) else { return }
        let speed = min(2, max(0.5, rate))
        voice.until = max(at, now) + Double(buffer.frameLength) / (44100 * Double(speed)) + 0.04
        voice.node.stop()
        voice.node.volume = gain
        voice.speed.rate = speed
        voice.node.scheduleBuffer(buffer, completionHandler: nil)
        if at > now { voice.node.play(at: AVAudioTime(hostTime: AVAudioTime.hostTime(forSeconds: at))) }
        else { voice.node.play() }
    }

    func charge(_ buffer: AVAudioPCMBuffer, _ gain: Float, _ power: Float) -> Bool {
        bow.speed.rate = 0.75 + min(100, max(0, power)) * 0.006
        guard !charging else { return false }
        charging = true
        bow.node.stop()
        bow.node.volume = 0
        bow.node.scheduleBuffer(buffer, at: nil, options: .loops, completionHandler: nil)
        bow.node.play()
        fade(bow, gain, 0.08)
        return true
    }

    func endCharge() {
        if charging { fade(bow, 0, 0.08) }
        charging = false
    }

    private func fade(_ voice: Voice, _ target: Float, _ duration: Double, delay: Double = 0) {
        voice.revision += 1
        let revision = voice.revision
        let initial = voice.node.volume
        let steps = max(1, Int(duration * 100))
        for i in 1...steps {
            control.asyncAfter(deadline: .now() + delay + duration * Double(i) / Double(steps)) { [weak voice] in
                guard let v = voice, v.revision == revision else { return }
                v.node.volume = initial + (target - initial) * Float(i) / Float(steps)
                if i == steps && target == 0 { v.node.stop() }
            }
        }
    }

    func stopMusic() {
        let track = tracks[current]
        if track.node.isPlaying { fade(track, 0, 0.4) }
    }

    func stopJingle() {
        jingle.until = 0
        if jingle.node.isPlaying { fade(jingle, 0, 0.05) }
    }

    func playMusic(_ file: AVAudioFile, _ head: Int64, _ loop: Int64, _ end: Int64,
                   _ gain: Float, _ once: Bool) {
        let now = PCM.now
        if once {
            jingle.revision += 1
            jingle.node.stop()
            jingle.node.volume = gain
            jingle.node.scheduleSegment(file, startingFrame: head, frameCount: AVAudioFrameCount(end - head),
                                        at: nil, completionHandler: nil)
            jingle.node.play()
            jingle.until = now + Double(end - head) / 44100
            return
        }
        current = 1 - current
        let track = tracks[current]
        track.node.stop()
        track.node.volume = 0
        let delay = max(0, jingle.until - now - 0.4)
        fade(track, gain, 0.6, delay: delay)
        // 前奏込みの最初の区間と、次の1周を予約。常に1区間先まで積んでおく。
        segment(track, file, head, loop, end)
        segment(track, file, loop, loop, end)
        if delay > 0 {
            track.node.play(at: AVAudioTime(hostTime: AVAudioTime.hostTime(forSeconds: now + delay)))
        } else { track.node.play() }
    }

    private func segment(_ voice: Voice, _ file: AVAudioFile, _ first: Int64, _ loop: Int64, _ end: Int64) {
        let revision = voice.revision
        voice.node.scheduleSegment(file, startingFrame: first, frameCount: AVAudioFrameCount(end - first),
                                   at: nil, completionCallbackType: .dataConsumed) { [weak self, weak voice] _ in
            self?.control.async { [weak self, weak voice] in
                guard let track = voice, track.revision == revision else { return }
                self?.segment(track, file, loop, loop, end)
            }
        }
    }
}

private enum PCM {
    static var now: Double { AVAudioTime.seconds(forHostTime: mach_absolute_time()) }
    static let format = AVAudioFormat(standardFormatWithSampleRate: 44100, channels: 2)!

    static func read(_ input: AVAudioFile) -> AVAudioPCMBuffer? {
        guard input.length > 0, input.length < 44100 * 30,
              let source = AVAudioPCMBuffer(pcmFormat: input.processingFormat, frameCapacity: AVAudioFrameCount(input.length)),
              (try? input.read(into: source)) != nil, source.frameLength > 0,
              let data = source.floatChannelData else { return nil }
        let ratio = input.processingFormat.sampleRate / format.sampleRate
        let count = Int(Double(source.frameLength) / ratio)
        guard count > 0, let out = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: AVAudioFrameCount(count)),
              let dest = out.floatChannelData else { return nil }
        out.frameLength = AVAudioFrameCount(count)
        for channel in 0..<2 {
            let src = data[min(channel, Int(input.processingFormat.channelCount) - 1)]
            if ratio == 1 {
                dest[channel].update(from: src, count: count)
            } else {
                for i in 0..<count {
                    let pos = Double(i) * ratio
                    let j = Int(pos)
                    let b = src[min(j + 1, Int(source.frameLength) - 1)]
                    dest[channel][i] = src[j] + (b - src[j]) * Float(pos - Double(j))
                }
            }
        }
        return out
    }

    // 和音、低音、風切り音。波形は再生スレッドの外で一度作り、同じ音を再利用する。
    static func synth(_ shape: String, _ from: Double, _ to: Double, _ duration: Double, _ q: Double) -> AVAudioPCMBuffer? {
        guard duration > 0, duration <= 4, from > 0, to > 0 else { return nil }
        let count = max(1, Int(44100 * duration))
        guard let buffer = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: AVAudioFrameCount(count)),
              let data = buffer.floatChannelData else { return nil }
        buffer.frameLength = AVAudioFrameCount(count)
        var phase = 0.0, low = 0.0, band = 0.0
        var seed: UInt32 = 73
        let bass = shape == "bass"
        for i in 0..<count {
            let t = Double(i) / Double(count)
            let hz = from * pow(to / from, min(1, t / (bass ? 0.64 : 1)))
            phase += hz / 44100
            phase -= floor(phase)
            let angle = 2 * Double.pi * phase
            let value: Double
            switch shape {
            case "bass": value = (sin(angle) + 0.44 * sin(2 * angle) + 0.19 * sin(3 * angle)) * 0.72
            case "triangle": value = 1 - 4 * abs(phase - 0.5)
            case "square": value = phase < 0.5 ? 1 : -1
            case "sawtooth": value = phase * 2 - 1
            case "lowpass", "highpass", "bandpass":
                seed = 1664525 &* seed &+ 1013904223
                let noise = Double(seed) / Double(UInt32.max) * 2 - 1
                let f = tan(Double.pi * min(16000, hz) / 44100)
                let damping = 1 / max(q, 0.1)
                let high = (noise - (damping + f) * band - low) / (1 + damping * f + f * f)
                let mid = band + f * high
                band = mid + f * high
                let bottom = low + f * mid
                low = bottom + f * mid
                value = shape == "lowpass" ? bottom : (shape == "highpass" ? high : mid * damping)
            default: value = sin(angle)
            }
            let attack = min(1, Double(i) / min(265, Double(count) * 0.15))
            let decay = bass ? exp(-2 * t - 6 * t * t) : exp(-6 * t)
            data[0][i] = Float(value * attack * decay * min(1, Double(count - i) / 90))
        }
        data[1].update(from: data[0], count: count)
        return buffer
    }
}
