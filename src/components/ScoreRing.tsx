import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { colors, fonts, themed } from '../theme';

/** Dairesel skor halkası (paylaşım kartı). */
export function ScoreRing({
  score,
  size = 180,
  stroke = 14,
  caption,
  empty,
}: {
  score: number;
  size?: number;
  stroke?: number;
  caption?: string;
  /** Skor yokken halkada "–" göster (0 kötü bir not gibi görünmesin). */
  empty?: boolean;
}) {
  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  const dashOffset = circumference * (1 - Math.max(0, Math.min(100, score)) / 100);

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.line} strokeWidth={stroke} fill="none" />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={colors.accent}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={dashOffset}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <Text allowFontScaling={false} style={[styles.number, { fontSize: size * 0.32 }]}>{empty ? '–' : score}</Text>
      {caption ? <Text style={styles.caption}>{caption}</Text> : null}
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  number: { fontFamily: fonts.heavy, color: colors.text }, // diğer skorlarla aynı yazı (Fraunces)
  caption: { fontSize: 13, fontWeight: '600', color: colors.muted, marginTop: -2 },
}));
