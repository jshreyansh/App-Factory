Pod::Spec.new do |s|
  s.name           = 'MirrorStudio'
  s.version        = '1.0.0'
  s.summary        = 'On-device pose detection, audio artwork and side-by-side export for MirrorStep'
  s.description    = 'Vision body pose, AVAsset artwork and an AVFoundation side-by-side compositor, all on the phone.'
  s.author         = ''
  s.homepage       = 'https://docs.expo.dev/modules/'
  s.platforms      = {
    :ios => '15.1'
  }
  s.source         = { git: '' }
  s.static_framework = true
  s.swift_version  = '5.9'

  s.dependency 'ExpoModulesCore'

  # Swift/Objective-C compatibility
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  s.source_files = "**/*.{h,m,mm,swift,hpp,cpp}"
end
