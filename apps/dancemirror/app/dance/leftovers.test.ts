import { isLeftoverUri } from "./leftovers"

const APP = "file:///var/mobile/Containers/Data/Application/ABC"

describe("leftover files", () => {
  it("counts share videos and copied recordings, never practice files", () => {
    expect(isLeftoverUri(`${APP}/Library/Caches/mirrorstep-1F2E.mp4`)).toBe(true)
    expect(isLeftoverUri(`${APP}/tmp/mirrorstep-9A.mp4`)).toBe(true)
    expect(isLeftoverUri(`${APP}/Library/Caches/ImagePicker/ABC.mov`)).toBe(true)
    expect(isLeftoverUri(`${APP}/Documents/sessions/s1/take-a.mp4`)).toBe(false)
    expect(isLeftoverUri(`${APP}/Documents/sessions/s1/reference.mp4`)).toBe(false)
    expect(isLeftoverUri(`${APP}/Library/Caches/mirrorstep-share-filler-1.mp4`)).toBe(false)
    expect(isLeftoverUri(`${APP}/Library/Caches/other-app-file.mp4`)).toBe(false)
  })
})
