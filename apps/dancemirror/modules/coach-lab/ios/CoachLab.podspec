Pod::Spec.new do |s|
  s.name           = 'CoachLab'
  s.version        = '0.1.0'
  s.summary        = 'Coach lab test: Apple Vision 3D body pose and a live RealityKit figure'
  s.description    = 'Camera, VNDetectHumanBodyPose3DRequest (iOS 17+) and a RealityKit figure you can turn and zoom, all on the phone.'
  s.author         = ''
  s.homepage       = 'https://docs.expo.dev/modules/'
  s.platforms      = {
    :ios => '15.1'
  }
  s.source         = { git: '' }
  s.static_framework = true
  s.swift_version  = '5.9'

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'RealityKit', 'Vision', 'AVFoundation'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  s.source_files = "**/*.{h,m,mm,swift,hpp,cpp}"
end
