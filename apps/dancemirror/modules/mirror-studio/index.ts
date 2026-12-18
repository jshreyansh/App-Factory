// On-phone tools for MirrorStep: body poses, music artwork, side-by-side export, TestFlight check,
// and the record camera with live pose (build 4 and later).
export { default } from "./src/MirrorStudioModule"
export type {
  LiveScoreAdvice,
  MediaInfo,
  PoseTrack,
  SideBySideOptions,
} from "./src/MirrorStudioModule"
export {
  MirrorCameraView,
  hasMirrorCamera,
  liveAdvice,
  liveScoreReady,
} from "./src/MirrorCameraView"
export type { LivePoseEvent, MirrorCameraHandle, MirrorCameraProps } from "./src/MirrorCameraView"
