import UIKit
import Capacitor
import AudioToolbox
import UniformTypeIdentifiers

/// The bridge view controller, extended to register the app's own plugins.
class MainViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(DevicePlugin())
    }
}

/**
 * iOS side of the `Device` plugin (Android: DevicePlugin.java). Same JS interface:
 * setSecure, setKeepAwake, vibrate, saveDocument, openDocument, getWindow, setWindowColor, linkState, openLinkSettings.
 *
 * iOS cannot block screenshots. While a secret screen is up, the app-switcher snapshot is
 * covered and a "captured" event tells the page to hide the role when screen recording
 * or mirroring starts.
 */
@objc(DevicePlugin)
public class DevicePlugin: CAPPlugin, CAPBridgedPlugin, UIDocumentPickerDelegate, UIAdaptivePresentationControllerDelegate {
    public let identifier = "DevicePlugin"
    public let jsName = "Device"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "setSecure", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setKeepAwake", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "vibrate", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "saveDocument", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "openDocument", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getWindow", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setWindowColor", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "linkState", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "openLinkSettings", returnType: CAPPluginReturnPromise)
    ]

    private static let maxReadBytes = 8_000_000

    private var secure = false
    private var cover: UIView?
    private var pickerCall: CAPPluginCall?
    private var pickerIsExport = false
    private var exportURL: URL?
    private var boundsObservation: NSKeyValueObservation?

    public override func load() {
        let nc = NotificationCenter.default
        nc.addObserver(self, selector: #selector(willResignActive), name: UIApplication.willResignActiveNotification, object: nil)
        nc.addObserver(self, selector: #selector(didBecomeActive), name: UIApplication.didBecomeActiveNotification, object: nil)
        nc.addObserver(self, selector: #selector(captureChanged), name: UIScreen.capturedDidChangeNotification, object: nil)
        nc.addObserver(self, selector: #selector(screenshotTaken), name: UIApplication.userDidTakeScreenshotNotification, object: nil)
        DispatchQueue.main.async { [weak self] in
            guard let self = self, let webView = self.bridge?.webView else { return }
            self.boundsObservation = webView.observe(\.bounds, options: [.new]) { [weak self] _, _ in
                guard let self = self else { return }
                self.notifyListeners("window", data: self.windowInfo())
            }
        }
    }

    deinit {
        NotificationCenter.default.removeObserver(self)
    }

    // MARK: Secret screens

    @objc func setSecure(_ call: CAPPluginCall) {
        let on = call.getBool("on") ?? false
        DispatchQueue.main.async {
            self.secure = on
            if !on { self.removeCover() }
            if on && UIScreen.main.isCaptured { self.notifyListeners("captured", data: ["on": true]) }
            call.resolve()
        }
    }

    @objc private func willResignActive() {
        guard secure, cover == nil, let view = bridge?.viewController?.view else { return }
        // The app-switcher snapshot is taken after this: show plain night stock instead of the screen.
        let v = UIView(frame: view.bounds)
        v.backgroundColor = UIColor(red: 0x17 / 255, green: 0x13 / 255, blue: 0x0f / 255, alpha: 1)
        v.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        view.addSubview(v)
        cover = v
    }

    @objc private func didBecomeActive() {
        removeCover()
    }

    private func removeCover() {
        cover?.removeFromSuperview()
        cover = nil
    }

    @objc private func captureChanged() {
        notifyListeners("captured", data: ["on": UIScreen.main.isCaptured])
    }

    /// iOS cannot prevent a screenshot; hide the role right after one so it can't be repeated.
    @objc private func screenshotTaken() {
        guard secure else { return }
        notifyListeners("captured", data: ["on": UIScreen.main.isCaptured, "screenshot": true])
    }

    // MARK: Screen, haptics

    @objc func setKeepAwake(_ call: CAPPluginCall) {
        let on = call.getBool("on") ?? false
        DispatchQueue.main.async {
            UIApplication.shared.isIdleTimerDisabled = on
            call.resolve()
        }
    }

    @objc func vibrate(_ call: CAPPluginCall) {
        let pattern = (call.getArray("pattern") ?? []).compactMap { ($0 as? NSNumber)?.doubleValue }
        let total = pattern.enumerated().filter { $0.offset % 2 == 0 }.reduce(0.0) { $0 + $1.element }
        DispatchQueue.main.async {
            if total > 120 {
                // Long patterns (time is up): the system vibration.
                AudioServicesPlaySystemSound(kSystemSoundID_Vibrate)
            } else {
                let style: UIImpactFeedbackGenerator.FeedbackStyle = total <= 10 ? .light : total <= 20 ? .medium : .heavy
                UIImpactFeedbackGenerator(style: style).impactOccurred()
            }
            call.resolve()
        }
    }

    // MARK: Files

    @objc func saveDocument(_ call: CAPPluginCall) {
        guard let data = call.getString("data") else {
            call.resolve(["status": "failed"])
            return
        }
        if pickerCall != nil {
            call.resolve(["status": "cancelled"])
            return
        }
        let raw = call.getString("name") ?? "shpyhun.json"
        let name = raw.replacingOccurrences(of: "/", with: "-").replacingOccurrences(of: ":", with: "-")
        let url = FileManager.default.temporaryDirectory.appendingPathComponent(name.isEmpty ? "shpyhun.json" : name)
        do {
            try Data(data.utf8).write(to: url, options: .atomic)
        } catch {
            call.resolve(["status": "failed"])
            return
        }
        DispatchQueue.main.async {
            let picker = UIDocumentPickerViewController(forExporting: [url], asCopy: true)
            self.present(picker, call: call, export: url)
        }
    }

    @objc func openDocument(_ call: CAPPluginCall) {
        if pickerCall != nil {
            call.resolve(["status": "cancelled"])
            return
        }
        DispatchQueue.main.async {
            // Messengers save JSON with odd types; validation happens on the content.
            let picker = UIDocumentPickerViewController(forOpeningContentTypes: [UTType.item], asCopy: true)
            picker.allowsMultipleSelection = false
            self.present(picker, call: call, export: nil)
        }
    }

    private func present(_ picker: UIDocumentPickerViewController, call: CAPPluginCall, export: URL?) {
        guard let vc = bridge?.viewController else {
            call.resolve(["status": export == nil ? "unreadable" : "failed"])
            return
        }
        pickerCall = call
        pickerIsExport = export != nil
        exportURL = export
        picker.delegate = self
        // A swipe-down dismissal calls no picker delegate method; this one catches it.
        picker.presentationController?.delegate = self
        vc.present(picker, animated: true)
    }

    private func finishPicker(_ result: [String: Any]) {
        if let url = exportURL { try? FileManager.default.removeItem(at: url) }
        exportURL = nil
        let call = pickerCall
        pickerCall = nil
        call?.resolve(result)
    }

    public func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) {
        finishPicker(["status": "cancelled"])
    }

    public func presentationControllerDidDismiss(_ presentationController: UIPresentationController) {
        if pickerCall != nil { finishPicker(["status": "cancelled"]) }
    }

    public func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
        if pickerIsExport {
            finishPicker(["status": urls.isEmpty ? "cancelled" : "saved"])
            return
        }
        guard let url = urls.first else {
            finishPicker(["status": "cancelled"])
            return
        }
        let scoped = url.startAccessingSecurityScopedResource()
        defer { if scoped { url.stopAccessingSecurityScopedResource() } }
        do {
            let size = (try? url.resourceValues(forKeys: [.fileSizeKey]).fileSize) ?? 0
            if size > DevicePlugin.maxReadBytes {
                finishPicker(["status": "too-big"])
                return
            }
            let data = try Data(contentsOf: url)
            if data.count > DevicePlugin.maxReadBytes {
                finishPicker(["status": "too-big"])
                return
            }
            finishPicker(["status": "ok", "name": url.lastPathComponent, "base64": data.base64EncodedString()])
            // asCopy: the picked file was copied into our tmp folder; don't keep it.
            try? FileManager.default.removeItem(at: url)
        } catch {
            finishPicker(["status": "unreadable"])
        }
    }

    // MARK: Window

    private func windowInfo() -> [String: Any] {
        let size = bridge?.webView?.bounds.size ?? UIScreen.main.bounds.size
        let screen = bridge?.viewController?.view.window?.bounds.size ?? UIScreen.main.bounds.size
        return [
            "width": Int(size.width.rounded(.down)),
            "height": Int(size.height.rounded(.down)),
            "classWidth": Int(screen.width.rounded(.down)),
            "classHeight": Int(screen.height.rounded(.down))
        ]
    }

    @objc func getWindow(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            call.resolve(self.windowInfo())
        }
    }

    /// iOS has no such setting: a link belongs to the app once its site names the app (docs/IOS.md).
    @objc func linkState(_ call: CAPPluginCall) {
        call.resolve(["state": "none"])
    }

    @objc func openLinkSettings(_ call: CAPPluginCall) {
        call.resolve()
    }

    /// `dark` (light icons in the bars) is Android's: here the page sets them through SystemBars.
    @objc func setWindowColor(_ call: CAPPluginCall) {
        guard let hex = call.getString("color"), let color = DevicePlugin.color(hex) else {
            call.resolve()
            return
        }
        DispatchQueue.main.async {
            // Shows behind the page on rubber-band scrolling and around the safe areas.
            self.bridge?.viewController?.view.backgroundColor = color
            self.bridge?.webView?.backgroundColor = color
            self.bridge?.webView?.scrollView.backgroundColor = color
            call.resolve()
        }
    }

    private static func color(_ hex: String) -> UIColor? {
        var s = hex.trimmingCharacters(in: .whitespaces)
        if s.hasPrefix("#") { s.removeFirst() }
        guard s.count == 6, let v = UInt32(s, radix: 16) else { return nil }
        return UIColor(
            red: CGFloat((v >> 16) & 0xff) / 255,
            green: CGFloat((v >> 8) & 0xff) / 255,
            blue: CGFloat(v & 0xff) / 255,
            alpha: 1
        )
    }
}
