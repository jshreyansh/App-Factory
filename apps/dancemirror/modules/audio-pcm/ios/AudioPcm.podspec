Pod::Spec.new do |s|
  s.name           = 'AudioPcm'
  s.version        = '1.0.0'
  s.summary        = 'On-device mono PCM audio decoder for Dance Mirror beat detection'
  s.description    = 'Decodes a local video audio track to mono Float32 PCM on iOS using AVAssetReader.'
  s.author         = ''
  s.homepage       = 'https://docs.expo.dev/modules/'
  s.platforms      = {
    :ios => '15.1',
    :tvos => '15.1'
  }
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  # Swift/Objective-C compatibility
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  s.source_files = "**/*.{h,m,mm,swift,hpp,cpp}"
end
