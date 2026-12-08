import { OnboardingScreen } from '@vibeplanner/core';
import { router } from 'expo-router';

export default function Onboarding() {
  return <OnboardingScreen onDone={() => router.replace('/')} />;
}
