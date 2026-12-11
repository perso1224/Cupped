import { Alert } from 'react-native';
import { LoginView } from '../components/LoginView';
import { tr } from '../i18n/tr';
import { saveProfile } from '../lib/storage';
import { setSurvey, setTourPending, useSurvey } from '../lib/survey';

/**
 * Anketten sonra: hesap önerilir ama zorunlu değil. "Hesapsız devam" denirse anket cevaplarıyla profil kurulur,
 * ana sayfada ipuçları başlar. "Zaten hesabım var" ile gelinmişse geri dönülünce anket başlar.
 */
export default function Login() {
  const survey = useSurvey();
  const pending = survey && 'profile' in survey ? survey.profile : null;
  if (!pending) {
    return <LoginView title={tr.account.title} body={tr.account.body} skipLabel={tr.account.backToSurvey} onSkip={() => setSurvey(null)} />;
  }
  return (
    <LoginView
      title={tr.account.afterSurveyTitle}
      body={tr.account.afterSurveyBody}
      skipLabel={tr.account.skip}
      onSkip={async () => {
        // Kayıt yazılamazsa düğme sessizce hiçbir şey yapmasın: kullanıcıya söylenir, yeniden dener
        try {
          await setTourPending(true);
          await saveProfile(pending);
          await setSurvey(null);
        } catch {
          Alert.alert(tr.onboarding.saveError);
        }
      }}
    />
  );
}
