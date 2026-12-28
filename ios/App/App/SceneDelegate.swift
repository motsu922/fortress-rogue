import UIKit
import Capacitor
import AuthenticationServices
import CryptoKit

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
    var playingStory = false
    override var supportedInterfaceOrientations: UIInterfaceOrientationMask {
        playingStory ? .allButUpsideDown : .landscape
    }

    override func capacitorDidLoad() {
        super.capacitorDidLoad()
        bridge?.registerPluginInstance(GameAudioPlugin())
        bridge?.registerPluginInstance(AppleAccountPlugin())
        bridge?.registerPluginInstance(ThermalMonitorPlugin())
        bridge?.registerPluginInstance(BattleOrientationPlugin())
    }
}

// 戦闘中は縦・横どちらでも操作できる。終了・途中離脱時は横のリザルトや編成へ戻す。
@objc(BattleOrientationPlugin)
public final class BattleOrientationPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "BattleOrientationPlugin"
    public let jsName = "BattleOrientation"
    public let pluginMethods: [CAPPluginMethod] = [CAPPluginMethod(name: "story", returnType: CAPPluginReturnPromise)]

    @objc func story(_ call: CAPPluginCall) {
        let enabled = call.getBool("enabled") ?? false
        DispatchQueue.main.async {
            guard let game = self.bridge?.viewController as? GameViewController else {
                call.reject("画面を切り替えられません")
                return
            }
            game.playingStory = enabled
            if #available(iOS 16.0, *) {
                game.setNeedsUpdateOfSupportedInterfaceOrientations()
                if !enabled {
                    game.view.window?.windowScene?.requestGeometryUpdate(.iOS(interfaceOrientations: .landscape))
                }
            } else {
                UIViewController.attemptRotationToDeviceOrientation()
            }
            call.resolve()
        }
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

// Apple の画面は現在のゲームのウィンドウからだけ開く。氏名・メールのスコープは要求しない。
@objc(AppleAccountPlugin)
public final class AppleAccountPlugin: CAPPlugin, CAPBridgedPlugin,
    ASAuthorizationControllerDelegate, ASAuthorizationControllerPresentationContextProviding {
    public let identifier = "AppleAccountPlugin"
    public let jsName = "AppleAccount"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "authorize", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise)
    ]

    @objc func status(_ call: CAPPluginCall) {
        guard let user = call.getString("user"), !user.isEmpty else {
            call.reject("Appleの連携先がありません"); return
        }
        ASAuthorizationAppleIDProvider().getCredentialState(forUserID: user) { state, error in
            if error != nil {
                call.reject("Appleの連携状態を確認できません"); return
            }
            call.resolve(["authorized": state == .authorized])
        }
    }

    private var pending: CAPPluginCall?
    private var anchor: UIWindow?
    private var controller: ASAuthorizationController?
    private var nonce = ""

    @objc func authorize(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard self.pending == nil, let window = self.bridge?.viewController?.view.window else {
                call.reject("Appleの画面を開けません"); return
            }
            self.pending = call
            self.anchor = window
            self.nonce = UUID().uuidString + UUID().uuidString
            let request = ASAuthorizationAppleIDProvider().createRequest()
            request.nonce = SHA256.hash(data: Data(self.nonce.utf8)).map { String(format: "%02x", $0) }.joined()
            let controller = ASAuthorizationController(authorizationRequests: [request])
            controller.delegate = self
            controller.presentationContextProvider = self
            self.controller = controller
            controller.performRequests()
        }
    }

    public func presentationAnchor(for controller: ASAuthorizationController) -> ASPresentationAnchor {
        anchor ?? ASPresentationAnchor()
    }

    private func clear() {
        pending = nil
        nonce = ""
        anchor = nil
        controller = nil
    }

    public func authorizationController(controller: ASAuthorizationController, didCompleteWithAuthorization result: ASAuthorization) {
        guard controller === self.controller else { return }
        defer { clear() }
        guard let apple = result.credential as? ASAuthorizationAppleIDCredential,
              let data = apple.identityToken, let token = String(data: data, encoding: .utf8),
              let code = apple.authorizationCode, let authCode = String(data: code, encoding: .utf8) else {
            pending?.reject("認証情報がありません"); return
        }
        pending?.resolve(["idToken": token, "rawNonce": nonce, "code": authCode])
    }

    public func authorizationController(controller: ASAuthorizationController, didCompleteWithError error: Error) {
        guard controller === self.controller else { return }
        defer { clear() }
        let cancelled = (error as? ASAuthorizationError)?.code == .canceled
        pending?.reject("Apple認証を完了できません", cancelled ? "cancelled" : "apple-error")
    }
}
