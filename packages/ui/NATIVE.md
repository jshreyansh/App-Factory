# Native parts in @app-factory/ui

Every app gets the same rule: use the platform's own control wherever one fits, and the
factory's themed component only where the platform has nothing better. Apps never choose;
they import from `@app-factory/ui` and the right file loads per platform
(`X.ios.tsx`, `X.android.tsx`, `X.native.tsx`, or `X.tsx` for the web preview).

| Piece | iPhone | Android | Web preview |
| --- | --- | --- | --- |
| Icons (`Icon`, names in `icons.ts`) | SF Symbols (`expo-symbols`) | Material Symbols, a Google font (`expo-symbols`) | Material Symbols |
| Segmented control (`Segmented`) | SwiftUI `Picker`, segmented style (`@expo/ui/swift-ui`) | Material 3 segmented buttons (`@expo/ui/jetpack-compose`) | HeroUI `Tabs` |
| Bottom sheet (`Sheet`) | `UISheetPresentationController` (TrueSheet) | Material bottom sheet (TrueSheet) | Themed JS sheet |
| Full-screen modals (paywall, sign-in) | Native page sheet (`presentation: "modal"`, react-native-screens) | Native modal | Web overlay |
| Screen navigation | UIKit navigation stack (native-stack) | Fragment stack (native-stack) | Browser history |
| Alerts and confirms | `Alert.alert` (UIAlertController) | Material dialog | `window.alert` |
| Text fields | `UITextField` (React Native `TextInput`, HeroUI styling) | `EditText` | Input |
| Haptics (`haptics`) | Taptic Engine (`expo-haptics`) | Vibration effects | None |
| Blur (`IconButton variant="glass"`) | `UIVisualEffectView` (`expo-blur`) | Experimental blur | CSS backdrop blur |
| Photo picker | PHPicker (`expo-image-picker`) | Android photo picker | File input |

Still themed by us on every platform, on purpose: buttons, cards, list rows, badges and
option cards. They carry the app's brand, and the system versions would make every app
look the same.

Ready to use from Expo UI when a screen needs them: context menus (`ContextMenu`),
menus (`Menu`), date pickers (`DatePicker`), toggles (`Toggle` / `Switch`) and sliders.
Add the iPhone and Android pair here first, then use it from the app.

The web preview can't draw SwiftUI or Compose, so screenshots from it show the web column.
Check native parts on a device build.
