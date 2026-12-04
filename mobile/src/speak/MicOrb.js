import { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { C } from '../theme';

// state: idle | listening | busy | speaking
export default function MicOrb({ state = 'idle', onPress, size = 84, label }) {
  const pulse = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (state !== 'listening') { pulse.setValue(1); return undefined; }
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1.25, duration: 700, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 1, duration: 700, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [state, pulse]);
  const color = state === 'listening' ? C.red : state === 'busy' ? C.stone : state === 'speaking' ? C.logo : C.blue;
  const icon = state === 'listening' ? 'mic' : state === 'speaking' ? 'volume-high' : state === 'busy' ? 'ellipsis-horizontal' : 'mic-outline';
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label || 'Microphone'} style={{ alignItems: 'center', justifyContent: 'center', width: size * 1.5, height: size * 1.5 }}>
      <Animated.View style={{ position: 'absolute', width: size, height: size, borderRadius: size / 2, backgroundColor: color, opacity: state === 'listening' ? 0.25 : 0, transform: [{ scale: pulse }] }} />
      <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={icon} size={size * 0.42} color={C.white} />
      </View>
    </Pressable>
  );
}
