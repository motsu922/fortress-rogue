import UIKit
import Capacitor
import AVFoundation

@UIApplicationMain
class AppDelegate: UIResponder, UIApplicationDelegate {

    var window: UIWindow?

    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        // Override point for customization after application launch.
        configureAudioSession()
        watchAudioChanges()
        return true
    }

    /// 音の受け渡しの設定は、ほかの物（広告の動画・画面収録の開始・イヤホンの抜き差し・電話など）に
    /// 変えられたまま戻らないことがある。変わりそうな時にもう一度頼み直す（DECISIONS 472）。
    func watchAudioChanges() {
        let nc = NotificationCenter.default
        nc.addObserver(forName: UIScreen.capturedDidChangeNotification, object: nil, queue: .main) { [weak self] _ in
            // 録画の開始・終了は続けて来る出口の変化に間引かれないよう、必ず頼む（DECISIONS 510）
            self?.configureAudioSession(force: true)
            // 録画は音を 1024 コマずつ受け取る。先に作った音の箱は小さい受け渡しに合わせた蓄えしか持たず、
            // 1回に 1/3 ほどしか届かない（残りが無音＝「ブー」）。受け渡しが変わり終わってから箱を作り直してもらう
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) { self?.notifyWebAudioRestart() }
        }
        nc.addObserver(forName: AVAudioSession.routeChangeNotification, object: nil, queue: .main) { [weak self] _ in
            self?.configureAudioSession()
        }
        nc.addObserver(forName: AVAudioSession.interruptionNotification, object: nil, queue: .main) { [weak self] note in
            let raw = note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt
            if raw == AVAudioSession.InterruptionType.ended.rawValue { self?.configureAudioSession() }
        }
        nc.addObserver(forName: AVAudioSession.mediaServicesWereResetNotification, object: nil, queue: .main) { [weak self] _ in
            self?.configureAudioSession()
        }
    }

    /// 音の受け渡しを小さく・48kHz にする（DECISIONS 456）。
    /// 録画の音が 1/50 秒ごとに 128 コマだけ鳴って残りが無音（「ブー」）だったため。
    /// 受け渡しは録画が受け取る 1024 コマ（48kHz で約 21 ミリ秒）より大きくする（DECISIONS 510・513）。
    /// 音の種類（マナーモードで鳴らない等）は変えない。
    private var lastAudioConfig = Date.distantPast
    func configureAudioSession(force: Bool = false) {
        // 頼み直しで通知がまた来ても、続けて何度も頼まない（0.5 秒あける）
        let now = Date()
        if !force && now.timeIntervalSince(lastAudioConfig) < 0.5 { return }
        lastAudioConfig = now
        let session = AVAudioSession.sharedInstance()
        try? session.setPreferredSampleRate(48000)
        // いつも 25 ミリ秒（48kHz で 1024 コマより大きい）。録画を始める前に作った音の箱も、録画が受け取る
        // 1024 コマぶんを先に作れるようにする。録画の中で大きくするだけ（510）では直らなかった（DECISIONS 513）
        try? session.setPreferredIOBufferDuration(0.025)
    }

    /// 画面収録・ミラーリング中か
    func isScreenCaptured() -> Bool {
        let screens = UIApplication.shared.connectedScenes.compactMap { ($0 as? UIWindowScene)?.screen }
        return screens.contains { $0.isCaptured }
    }

    /// ゲーム（WebView）に、音の箱を作り直すよう知らせる（src/platform/lifecycle.ts の nativeaudiorestart）
    func notifyWebAudioRestart() {
        for scene in UIApplication.shared.connectedScenes {
            guard let ws = scene as? UIWindowScene else { continue }
            for w in ws.windows {
                if let vc = w.rootViewController as? CAPBridgeViewController {
                    vc.bridge?.triggerWindowJSEvent(eventName: "nativeaudiorestart")
                    return
                }
            }
        }
    }

    func applicationWillResignActive(_ application: UIApplication) {
        // Sent when the application is about to move from active to inactive state. This can occur for certain types of temporary interruptions (such as an incoming phone call or SMS message) or when the user quits the application and it begins the transition to the background state.
        // Use this method to pause ongoing tasks, disable timers, and invalidate graphics rendering callbacks. Games should use this method to pause the game.
    }

    func applicationDidEnterBackground(_ application: UIApplication) {
        // Use this method to release shared resources, save user data, invalidate timers, and store enough application state information to restore your application to its current state in case it is terminated later.
        // If your application supports background execution, this method is called instead of applicationWillTerminate: when the user quits.
    }

    func applicationWillEnterForeground(_ application: UIApplication) {
        // Called as part of the transition from the background to the active state; here you can undo many of the changes made on entering the background.
    }

    func applicationDidBecomeActive(_ application: UIApplication) {
        configureAudioSession()
        // Restart any tasks that were paused (or not yet started) while the application was inactive. If the application was previously in the background, optionally refresh the user interface.
    }

    func applicationWillTerminate(_ application: UIApplication) {
        // Called when the application is about to terminate. Save data if appropriate. See also applicationDidEnterBackground:.
    }

    func application(_ application: UIApplication,
                     configurationForConnecting connectingSceneSession: UISceneSession,
                     options: UIScene.ConnectionOptions) -> UISceneConfiguration {
        let config = UISceneConfiguration(name: "Default Configuration",
                                          sessionRole: connectingSceneSession.role)
        config.delegateClass = SceneDelegate.self
        return config
    }
}
