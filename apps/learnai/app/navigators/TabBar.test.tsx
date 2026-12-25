import { createBottomTabNavigator } from "@react-navigation/bottom-tabs"
import { NavigationContainer } from "@react-navigation/native"
import { fireEvent, render, screen } from "@testing-library/react-native"

import { resetProgress } from "@/game/progress"
import { MapScreen } from "@/screens/MapScreen"
import { ProfileScreen } from "@/screens/ProfileScreen"
import { RoadScreen } from "@/screens/RoadScreen"

import type { TabParamList } from "./navigationTypes"
import { TabBar } from "./TabBar"

jest.mock("@/game/sound", () => ({ fx: jest.fn() }))
jest.mock("@/game/haptics", () => {
  const fn = () => Promise.resolve()
  return { haptic: { tick: fn, light: fn, right: fn, wrong: fn, press: fn, celebrate: fn } }
})
jest.mock("@app-factory/telemetry", () => ({ track: jest.fn() }))

const Tabs = createBottomTabNavigator<TabParamList>()

beforeEach(() => resetProgress())

describe("the bottom tabs", () => {
  it("moves between Learn, Road and Profile", async () => {
    render(
      <NavigationContainer>
        <Tabs.Navigator tabBar={(p) => <TabBar {...p} />} screenOptions={{ headerShown: false }}>
          <Tabs.Screen name="Learn" component={MapScreen} />
          <Tabs.Screen name="Road" component={RoadScreen} />
          <Tabs.Screen name="Profile" component={ProfileScreen} />
        </Tabs.Navigator>
      </NavigationContainer>,
    )
    expect(await screen.findByText("START")).toBeTruthy()
    fireEvent.press(screen.getByLabelText("ROAD tab"))
    expect(await screen.findByText("YOU ARE HERE")).toBeTruthy()
    fireEvent.press(screen.getByLabelText("PROFILE tab"))
    expect(await screen.findByText("WHAT YOU KNOW NOW")).toBeTruthy()
    fireEvent.press(screen.getByLabelText("LEARN tab"))
    expect(await screen.findByText("START")).toBeTruthy()
  })
})
