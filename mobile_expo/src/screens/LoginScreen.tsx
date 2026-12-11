import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import {
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
} from 'firebase/auth';
import { Colors, Gradients } from '../config/theme';
import { getFirebaseAuth } from '../services/firebaseClient';
import { sendEmailOtpViaEmailJS } from '../services/authService';

const EMAIL_REGEX = /^[\w-.]+@([\w-]+\.)+[\w-]{2,4}$/;

function mapFirebaseError(err: any): string {
  const code = String(err?.code ?? '');
  if (code === 'auth/user-not-found' || code === 'user-not-found') {
    return 'No user found for that email.';
  }
  if (code === 'auth/wrong-password' || code === 'wrong-password') {
    return 'Wrong password provided.';
  }
  if (code === 'auth/email-already-in-use' || code === 'email-already-in-use') {
    return 'The account already exists.';
  }
  if (code === 'auth/weak-password' || code === 'weak-password') {
    return 'The password provided is too weak.';
  }
  if (code === 'auth/invalid-credential' || code === 'invalid-credential') {
    return 'Invalid email or password.';
  }
  return String(err?.message || 'An error occurred. Please try again.').replace(/^Firebase:\s*/i, '');
}

export const LoginScreen: React.FC = () => {
  const [isLogin, setIsLogin] = useState(true);
  const [registerStep, setRegisterStep] = useState<0 | 1 | 2>(0);
  const [generatedOtp, setGeneratedOtp] = useState<string | null>(null);

  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [hidePassword, setHidePassword] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const hasMinLen = password.length >= 8;
  const hasUpperAndLower = /[A-Z]/.test(password) && /[a-z]/.test(password);
  const hasDigit = /[0-9]/.test(password);
  const hasSpecial = /[!@#$&*~%]/.test(password);

  const handleSubmit = async () => {
    const cleanEmail = email.trim();
    setErrorMsg(null);

    if (isLogin || (!isLogin && registerStep === 0)) {
      if (!cleanEmail) {
        setErrorMsg('Email is required');
        return;
      }
      if (!EMAIL_REGEX.test(cleanEmail)) {
        setErrorMsg('Enter a valid email address');
        return;
      }
    }

    if (!isLogin && registerStep === 0) {
      setSubmitting(true);
      try {
        const code = await sendEmailOtpViaEmailJS(cleanEmail);
        setGeneratedOtp(code);
        setOtp('');
        setRegisterStep(1);
        Alert.alert('OTP Sent', `Real 6-digit OTP sent to ${cleanEmail}`);
      } catch (e: any) {
        setErrorMsg(`Unexpected error: ${e?.message || e}`);
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (!isLogin && registerStep === 1) {
      if (!otp.trim()) {
        setErrorMsg('OTP is required');
        return;
      }
      if (generatedOtp && otp.trim() === generatedOtp) {
        setRegisterStep(2);
      } else {
        setErrorMsg('Invalid OTP. Please try again.');
      }
      return;
    }

    if (!password) {
      setErrorMsg('Password is required');
      return;
    }

    if (isLogin) {
      if (password.length < 6) {
        setErrorMsg('Password must be at least 6 characters');
        return;
      }
      setSubmitting(true);
      try {
        await signInWithEmailAndPassword(getFirebaseAuth(), cleanEmail, password.trim());
      } catch (err: any) {
        setErrorMsg(mapFirebaseError(err));
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // Signup step 2
    if (!hasMinLen) {
      setErrorMsg('Password must be at least 8 characters');
      return;
    }
    if (!hasUpperAndLower) {
      setErrorMsg('Must contain both uppercase & lowercase letters');
      return;
    }
    if (!hasDigit) {
      setErrorMsg('Must contain at least one number');
      return;
    }
    if (!hasSpecial) {
      setErrorMsg('Must contain at least one special character (!@#$&*~%)');
      return;
    }
    if (!confirmPassword) {
      setErrorMsg('Please confirm password');
      return;
    }
    if (confirmPassword !== password) {
      setErrorMsg('Passwords do not match');
      return;
    }

    setSubmitting(true);
    try {
      await createUserWithEmailAndPassword(getFirebaseAuth(), cleanEmail, password.trim());
      Alert.alert('Success', 'Account created successfully!');
    } catch (err: any) {
      setErrorMsg(mapFirebaseError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotPassword = async () => {
    const cleanEmail = email.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      Alert.alert(
        'Forgot Password?',
        'Please enter your registered email address in the Email field first.',
      );
      return;
    }
    try {
      await sendPasswordResetEmail(getFirebaseAuth(), cleanEmail);
      Alert.alert(
        'Reset Link Sent',
        `Password reset link sent to ${cleanEmail}. Please check your inbox.`,
      );
    } catch {
      Alert.alert('Error', 'Failed to send reset link. Ensure this email is registered.');
    }
  };

  const titleText = isLogin
    ? 'Welcome Back!'
    : registerStep === 0
    ? 'Create Account'
    : registerStep === 1
    ? 'Verify OTP'
    : 'Set Password';

  const subtitleText = isLogin
    ? 'Sign in to access your farm dashboard'
    : 'Join our community of modern farmers';

  const buttonLabel = isLogin
    ? 'Login'
    : registerStep === 0
    ? 'Verify'
    : registerStep === 1
    ? 'Check Status'
    : 'Sign Up';

  return (
    <View style={styles.root}>
      <LinearGradient colors={Gradients.primary} style={styles.header}>
        <View style={styles.logoBadge}>
          <MaterialCommunityIcons name="leaf" size={38} color={Colors.primary} />
        </View>
        <Text style={styles.brand}>Kisan Mitra</Text>
        <Text style={styles.tagline}>Your Smart Agriculture Companion</Text>
      </LinearGradient>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.formContainer} keyboardShouldPersistTaps="handled">
          <View style={styles.card}>
            <Text style={styles.title}>{titleText}</Text>
            <Text style={styles.subtitle}>{subtitleText}</Text>

            {(isLogin || (!isLogin && registerStep === 0)) && (
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Email</Text>
                <TextInput
                  value={email}
                  onChangeText={setEmail}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  placeholder="name@example.com"
                  placeholderTextColor={Colors.textHint}
                  style={styles.input}
                />
              </View>
            )}

            {!isLogin && registerStep === 1 && (
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Enter Email OTP</Text>
                <TextInput
                  value={otp}
                  onChangeText={setOtp}
                  keyboardType="number-pad"
                  placeholder="123456"
                  placeholderTextColor={Colors.textHint}
                  style={styles.input}
                />
              </View>
            )}

            {(isLogin || (!isLogin && registerStep === 2)) && (
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>{isLogin ? 'Password' : 'Create Password'}</Text>
                <View style={styles.passwordWrap}>
                  <TextInput
                    value={password}
                    onChangeText={setPassword}
                    secureTextEntry={hidePassword}
                    placeholder="Enter your password"
                    placeholderTextColor={Colors.textHint}
                    style={[styles.input, { flex: 1, borderWidth: 0 }]}
                  />
                  <TouchableOpacity onPress={() => setHidePassword((p) => !p)} style={styles.eyeBtn}>
                    <MaterialCommunityIcons
                      name={hidePassword ? 'eye-off-outline' : 'eye-outline'}
                      size={20}
                      color={Colors.textSecondary}
                    />
                  </TouchableOpacity>
                </View>

                {!isLogin && registerStep === 2 && (
                  <View style={styles.criteriaBox}>
                    <Text style={styles.criteriaHeading}>Password Requirements:</Text>
                    <CriteriaRow met={hasMinLen} text="At least 8 characters" />
                    <CriteriaRow
                      met={hasUpperAndLower}
                      text="Both uppercase & lowercase letters"
                    />
                    <CriteriaRow met={hasDigit} text="At least one number (0-9)" />
                    <CriteriaRow
                      met={hasSpecial}
                      text="At least one special character (!@#$&*~%)"
                    />
                  </View>
                )}
              </View>
            )}

            {!isLogin && registerStep === 2 && (
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Confirm Password</Text>
                <TextInput
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  secureTextEntry={hidePassword}
                  placeholder="Re-enter your password"
                  placeholderTextColor={Colors.textHint}
                  style={styles.input}
                />
              </View>
            )}

            {isLogin && (
              <TouchableOpacity onPress={handleForgotPassword} style={styles.forgotBtn}>
                <Text style={styles.forgotText}>Forgot Password?</Text>
              </TouchableOpacity>
            )}

            {errorMsg && (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{errorMsg}</Text>
              </View>
            )}

            <TouchableOpacity
              style={[styles.primaryBtn, submitting && { opacity: 0.7 }]}
              onPress={handleSubmit}
              disabled={submitting}
            >
              {submitting ? (
                <ActivityIndicator color={Colors.white} />
              ) : (
                <Text style={styles.primaryBtnText}>{buttonLabel}</Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.switchBtn}
              onPress={() => {
                setIsLogin((prev) => !prev);
                setRegisterStep(0);
                setOtp('');
                setConfirmPassword('');
                setErrorMsg(null);
              }}
            >
              <Text style={styles.switchText}>
                {isLogin ? "Don't have an account? " : 'Already have an account? '}
                <Text style={styles.switchTextBold}>{isLogin ? 'Register' : 'Login'}</Text>
              </Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
};

const CriteriaRow: React.FC<{ met: boolean; text: string }> = ({ met, text }) => (
  <View style={styles.criteriaRow}>
    <MaterialCommunityIcons
      name={met ? 'check-circle' : 'circle-outline'}
      size={14}
      color={met ? Colors.success : Colors.textHint}
    />
    <Text style={[styles.criteriaText, met && { color: Colors.success }]}>{text}</Text>
  </View>
);

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.primaryDark },
  header: {
    paddingTop: 58,
    paddingBottom: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoBadge: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: Colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  brand: { fontSize: 28, fontWeight: '800', color: Colors.white },
  tagline: { fontSize: 13, color: '#E8F5E9', marginTop: 4 },
  formContainer: { flexGrow: 1 },
  card: {
    flex: 1,
    backgroundColor: Colors.white,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    padding: 24,
  },
  title: { fontSize: 24, fontWeight: '700', color: Colors.textPrimary },
  subtitle: { fontSize: 13, color: Colors.textSecondary, marginTop: 4, marginBottom: 22 },
  fieldGroup: { marginBottom: 16 },
  label: { fontSize: 13, fontWeight: '600', color: Colors.textPrimary, marginBottom: 6 },
  input: {
    borderWidth: 1,
    borderColor: Colors.divider,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: Colors.textPrimary,
    backgroundColor: Colors.surfaceVariant,
  },
  passwordWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.divider,
    borderRadius: 12,
    backgroundColor: Colors.surfaceVariant,
  },
  eyeBtn: { paddingHorizontal: 12 },
  criteriaBox: {
    backgroundColor: '#F9FAFB',
    borderRadius: 10,
    padding: 10,
    marginTop: 8,
    gap: 4,
  },
  criteriaHeading: { fontSize: 11, fontWeight: '700', color: Colors.textSecondary, marginBottom: 2 },
  criteriaRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  criteriaText: { fontSize: 11.5, color: Colors.textSecondary },
  forgotBtn: { alignSelf: 'flex-end', marginBottom: 18 },
  forgotText: { fontSize: 13, fontWeight: '600', color: Colors.primary },
  errorBox: {
    backgroundColor: Colors.errorContainer,
    borderRadius: 10,
    padding: 10,
    marginBottom: 14,
  },
  errorText: { color: Colors.error, fontSize: 13, fontWeight: '500' },
  primaryBtn: {
    backgroundColor: Colors.primary,
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
  },
  primaryBtnText: { color: Colors.white, fontSize: 16, fontWeight: '700' },
  switchBtn: { marginTop: 22, alignItems: 'center' },
  switchText: { fontSize: 13.5, color: Colors.textSecondary },
  switchTextBold: { color: Colors.primary, fontWeight: '700' },
});
