import ExpoModulesCore

/// Coach lab: a test of Apple's 3D body pose with a live 3D figure. Not part of the MirrorStep
/// release; it only ships in the separate 1.1 lab build.
public class CoachLabModule: Module {
  public func definition() -> ModuleDefinition {
    Name("CoachLab")

    /// 3D body pose needs iOS 17 and a real phone (it runs on the Neural Engine).
    Function("isSupported") { () -> Bool in
      #if targetEnvironment(simulator)
        return false
      #else
        if #available(iOS 17.0, *) { return true }
        return false
      #endif
    }

    View(CoachLabView.self) {
      Events("onCameraReady", "onPose3D", "onCameraError")

      Prop("facing") { (view: CoachLabView, value: String) in
        view.setFacing(value)
      }

      Prop("frozen") { (view: CoachLabView, value: Bool) in
        view.setFrozen(value)
      }

      Prop("swapped") { (view: CoachLabView, value: Bool) in
        view.setSwapped(value)
      }

      Prop("pipTop") { (view: CoachLabView, value: Double) in
        view.setPipTop(value)
      }

      Prop("smoothing") { (view: CoachLabView, value: Double) in
        view.setSmoothing(value)
      }

      AsyncFunction("resetView") { (view: CoachLabView) in
        view.resetOrbit()
      }.runOnQueue(.main)

      AsyncFunction("turnView") { (view: CoachLabView, degrees: Double) in
        view.turnOrbit(degrees: degrees)
      }.runOnQueue(.main)
    }
  }
}
