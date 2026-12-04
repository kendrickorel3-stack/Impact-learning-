import { Image, Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { fmtPrice } from '../data';
import { C, F } from '../theme';

const TINT = { language: '#A6472E', data: '#3454D1', tech: '#1855D6', lab: '#0E8A7D', agri: '#4C8C1F' };
export const tintFor = (slug = '') => {
  const s = slug.toLowerCase();
  if (s.includes('lang')) return TINT.language;
  if (s.includes('data')) return TINT.data;
  if (s.includes('tech')) return TINT.tech;
  if (s.includes('lab')) return TINT.lab;
  if (s.includes('agri')) return TINT.agri;
  return C.blue;
};

export function Thumb({ course, height }) {
  const tint = tintFor(course.category_slug);
  if (course.thumbnail_url) return <Image source={{ uri: course.thumbnail_url }} style={{ width: '100%', height, backgroundColor: C.stoneSoft }} resizeMode="cover" />;
  return (
    <View style={{ width: '100%', height, backgroundColor: tint, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontFamily: F.display, fontSize: height * 0.4, color: 'rgba(255,255,255,0.9)' }}>{(course.title || '?')[0]}</Text>
    </View>
  );
}

export const Rating = ({ course }) => course.rating ? (
  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
    <Ionicons name="star" size={12} color={C.amber} />
    <Text style={{ fontFamily: F.semi, fontSize: 12, color: C.ink, marginLeft: 3 }}>{course.rating}</Text>
    <Text style={{ fontFamily: F.body, fontSize: 12, color: C.soft }}> ({course.ratingCount})</Text>
  </View>
) : <Text style={{ fontFamily: F.body, fontSize: 12, color: C.soft }}>New</Text>;

export default function CourseCard({ course, onPress, width = 220 }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={{ width, backgroundColor: C.white, borderWidth: 1, borderColor: C.stone, borderRadius: 3, marginRight: 12, overflow: 'hidden' }}>
      <View style={{ borderTopWidth: 3, borderTopColor: tintFor(course.category_slug) }}><Thumb course={course} height={width * 0.56} /></View>
      <View style={{ padding: 12 }}>
        <Text style={{ fontFamily: F.bold, fontSize: 11, color: C.soft, letterSpacing: 0.4 }}>{(course.level || 'COURSE').toUpperCase()}</Text>
        <Text numberOfLines={2} style={{ fontFamily: F.semi, fontSize: 15, color: C.ink, marginVertical: 4, minHeight: 40 }}>{course.title}</Text>
        <Text numberOfLines={1} style={{ fontFamily: F.body, fontSize: 12, color: C.soft, marginBottom: 8 }}>{course.instructor_name || 'IMPACT instructor'}</Text>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Rating course={course} />
          <Text style={{ fontFamily: F.bold, fontSize: 15, color: C.ink }}>{fmtPrice(course.price)}</Text>
        </View>
      </View>
    </Pressable>
  );
}
