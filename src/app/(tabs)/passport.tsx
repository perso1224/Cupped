import { StyleSheet, Text } from 'react-native';
import { withThemeScope } from '../../components/ThemeScope';
import { PassportView } from '../../components/PassportView';
import { tr } from '../../i18n/tr';
import { type, themed } from '../../theme';

export default withThemeScope(Passport);

function Passport() {
  return <PassportView header={<Text accessibilityRole="header" style={styles.title}>{tr.passport.title}</Text>} />;
}

const styles = themed(() => StyleSheet.create({
  title: { ...type.largeTitle },
}));
