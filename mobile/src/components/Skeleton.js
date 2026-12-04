import { useEffect, useRef } from 'react';
import { Animated } from 'react-native';
import { C } from '../theme';

export default function Skeleton({ w = '100%', h = 16, style }) {
  const o = useRef(new Animated.Value(0.5)).current;
  useEffect(() => {
    const a = Animated.loop(Animated.sequence([
      Animated.timing(o, { toValue: 1, duration: 700, useNativeDriver: true }),
      Animated.timing(o, { toValue: 0.5, duration: 700, useNativeDriver: true }),
    ]));
    a.start();
    return () => a.stop();
  }, [o]);
  return <Animated.View style={[{ width: w, height: h, backgroundColor: C.stoneSoft, borderRadius: 3, opacity: o }, style]} />;
}
