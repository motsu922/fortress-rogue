import UIKit
import Capacitor

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }

        if window == nil { window = UIWindow(windowScene: windowScene) }
        if !(window?.rootViewController is GameViewController) {
            window?.rootViewController = GameViewController()
        }
        window?.makeKeyAndVisible()

        SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        SceneDelegateProxy.shared.scene(scene, openURLContexts: URLContexts)
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        SceneDelegateProxy.shared.scene(scene, continue: userActivity)
    }
}

final class GameViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        super.capacitorDidLoad()
        bridge?.registerPluginInstance(GameAudioPlugin())
        bridge?.registerPluginInstance(ThermalMonitorPlugin())
    }
}

// iOSの負荷判定が変わったときだけ通知する。起動時の値はJSの登録まで保持。
@objc(ThermalMonitorPlugin)
public final class ThermalMonitorPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "ThermalMonitorPlugin"
    public let jsName = "ThermalMonitor"
    public let pluginMethods: [CAPPluginMethod] = []

    public override func load() {
        let center = NotificationCenter.default
        center.addObserver(self, selector: #selector(stateChanged(_:)), name: ProcessInfo.thermalStateDidChangeNotification, object: nil)
        center.addObserver(self, selector: #selector(stateChanged(_:)), name: UIApplication.didBecomeActiveNotification, object: nil)
        reportState()
    }

    @objc private func stateChanged(_ notification: Notification) { reportState() }

    private func reportState() {
        DispatchQueue.main.async { [weak self] in
            self?.notifyListeners("thermal", data: ["level": ProcessInfo.processInfo.thermalState.rawValue], retainUntilConsumed: true)
        }
    }
}
