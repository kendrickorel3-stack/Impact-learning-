import { Pressable, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { C, F, R } from '../theme';

export const Card = ({ children, style, bg = C.white }) => (
  <View style={[{ backgroundColor: bg, borderWidth: 1, borderColor: C.stone, borderRadius: R, padding: 14, marginBottom: 12 }, style]}>{children}</View>
);
export const H = ({ children, size = 24, style }) => (
  <Text accessibilityRole="header" style={[{ fontFamily: F.display, fontSize: size, color: C.ink, lineHeight: size * 1.25 }, style]}>{children}</Text>
);
export const T = ({ children, style, soft, bold, ...rest }) => (
  <Text {...rest} style={[{ fontFamily: bold ? F.semi : F.body, fontSize: 14, color: soft ? C.soft : C.ink }, style]}>{children}</Text>
);
export const Pill = ({ children, color = C.blue }) => (
  <Text style={{ fontFamily: F.bold, fontSize: 11, letterSpacing: 0.4, color }}>{children}</Text>
);
export function Button({ title, onPress, kind = 'primary', icon, style }) {
  const bg = kind === 'primary' ? C.blue : kind === 'amber' ? C.amber : kind === 'danger' ? C.white : C.white;
  const fg = kind === 'primary' ? C.white : kind === 'amber' ? C.ink : kind === 'danger' ? C.red : C.blue;
  const bd = kind === 'amber' ? C.amber : kind === 'danger' ? C.red : C.blue;
  return (
    <Pressable accessibilityRole="button" onPress={onPress}
      style={({ pressed }) => [{ minHeight: 48, borderRadius: R, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, backgroundColor: bg, borderWidth: 1, borderColor: bd, opacity: pressed ? 0.85 : 1 }, style]}>
      {icon && <Ionicons name={icon} size={16} color={fg} style={{ marginRight: 8 }} />}
      <Text style={{ fontFamily: F.bold, fontSize: 15, color: fg }}>{title}</Text>
    </Pressable>
  );
}
export const Bar = ({ pct, color = C.blue, track = C.stoneSoft, h = 6 }) => (
  <View style={{ height: h, backgroundColor: track, borderRadius: h / 2, overflow: 'hidden' }}>
    <View style={{ height: h, width: `${Math.max(0, Math.min(100, pct))}%`, backgroundColor: color, borderRadius: h / 2 }} />
  </View>
);
export const Chip = ({ label, onPress, active }) => (
  <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: !!active }}
    style={{ borderWidth: 1, borderColor: active ? C.blue : C.stone, backgroundColor: active ? C.blueSoft : C.white, borderRadius: R, paddingVertical: 10, paddingHorizontal: 14, marginRight: 8, marginBottom: 8 }}>
    <Text style={{ fontFamily: F.semi, fontSize: 13, color: active ? C.blueDeep : C.ink }}>{label}</Text>
  </Pressable>
);
// Segmented control used by Learn and Login.
export function Segments({ value, options, onChange }) {
  return (
    <View style={{ flexDirection: 'row', backgroundColor: C.stoneSoft, borderRadius: R, padding: 4 }}>
      {options.map(([k, l]) => (
        <Pressable key={k} onPress={() => onChange(k)} accessibilityRole="tab" accessibilityState={{ selected: value === k }}
          style={{ flex: 1, minHeight: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 2, backgroundColor: value === k ? C.white : 'transparent' }}>
          <Text style={{ fontFamily: value === k ? F.bold : F.semi, fontSize: 14, color: value === k ? C.blue : C.soft }}>{l}</Text>
        </Pressable>
      ))}
    </View>
  );
}
export const SectionHead = ({ title, action, onAction, style }) => (
  <View style={[{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 10, marginBottom: 10 }, style]}>
    <H size={19}>{title}</H>
    {!!action && <Pressable onPress={onAction} hitSlop={10}><Text style={{ fontFamily: F.bold, fontSize: 13, color: C.blue }}>{action}</Text></Pressable>}
  </View>
);
// Day-of-week / date / time block for classes.
export function DateBlock({ iso, withTime }) {
  const d = new Date(iso);
  return (
    <View style={{ width: 52, alignItems: 'center', borderRightWidth: 1, borderRightColor: C.stoneSoft, paddingRight: 12, marginRight: 12 }}>
      <Text style={{ fontFamily: F.bold, fontSize: 11, color: C.red }}>{d.toLocaleDateString('en-GB', { weekday: 'short' }).toUpperCase()}</Text>
      <Text style={{ fontFamily: F.display, fontSize: 22, color: C.ink }}>{d.getDate()}</Text>
      {withTime && <Text style={{ fontFamily: F.body, fontSize: 11, color: C.soft }}>{d.toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true })}</Text>}
    </View>
  );
}
// Circular progress (0–100).
export function Ring({ pct, size = 84, stroke = 8, color = C.amber, track = 'rgba(255,255,255,0.15)', children }) {
  const r = (size - stroke) / 2, len = 2 * Math.PI * r, p = Math.max(0, Math.min(100, pct));
  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={track} strokeWidth={stroke} fill="none" />
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={stroke} fill="none" strokeLinecap="round"
          strokeDasharray={`${(len * p) / 100} ${len}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      </Svg>
      <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}>{children}</View>
    </View>
  );
}
