import React from 'react';
import { ActivityIndicator, View } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Colors } from '../config/theme';
import { useApp } from '../context/AppContext';
import { MainTabParamList, RootStackParamList } from './types';
import { LoginScreen } from '../screens/LoginScreen';
import { ProfileSetupScreen } from '../screens/ProfileSetupScreen';
import { HomeScreen } from '../screens/HomeScreen';
import { CropsScreen } from '../screens/CropsScreen';
import { ProfileScreen } from '../screens/ProfileScreen';
import { WeatherScreen } from '../screens/WeatherScreen';
import { WeeklyForecastScreen } from '../screens/WeeklyForecastScreen';
import { MarketScreen } from '../screens/MarketScreen';
import { CropRecommendationScreen } from '../screens/CropRecommendationScreen';
import { FertilizerScreen } from '../screens/FertilizerScreen';
import { ProfitAnalyzerScreen } from '../screens/ProfitAnalyzerScreen';
import { ManageFarmsScreen } from '../screens/ManageFarmsScreen';
import { EditFarmScreen } from '../screens/EditFarmScreen';
import { EditProfileScreen } from '../screens/EditProfileScreen';
import { SettingsScreen } from '../screens/SettingsScreen';
import { HelpSupportScreen } from '../screens/HelpSupportScreen';
import { PrivacyPolicyScreen } from '../screens/PrivacyPolicyScreen';

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator<MainTabParamList>();

const MainTabs: React.FC = () => {
  const { t } = useApp();

  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: route.name !== 'Home',
        headerStyle: { backgroundColor: Colors.primary },
        headerTintColor: Colors.white,
        headerTitleStyle: { fontWeight: '700' },
        tabBarActiveTintColor: Colors.primary,
        tabBarInactiveTintColor: Colors.textSecondary,
        tabBarIcon: ({ color, size }) => {
          const iconName =
            route.name === 'Home'
              ? 'home-outline'
              : route.name === 'Crops'
              ? 'sprout-outline'
              : 'account-outline';
          return <MaterialCommunityIcons name={iconName} size={size} color={color} />;
        },
      })}
    >
      <Tab.Screen
        name="Home"
        component={HomeScreen}
        options={{ tabBarLabel: t('Home') }}
      />
      <Tab.Screen
        name="Crops"
        component={CropsScreen}
        options={{ tabBarLabel: t('Crops'), title: t('Farm Management') }}
      />
      <Tab.Screen
        name="Profile"
        component={ProfileScreen}
        options={{ tabBarLabel: t('Profile'), title: t('Profile') }}
      />
    </Tab.Navigator>
  );
};

export const RootNavigator: React.FC = () => {
  const { user, authLoading, farms, farmsLoading, userProfile, t } = useApp();

  if (authLoading || (user && farmsLoading && !userProfile)) {
    return (
      <View
        style={{
          flex: 1,
          justifyContent: 'center',
          alignItems: 'center',
          backgroundColor: Colors.background,
        }}
      >
        <ActivityIndicator size="large" color={Colors.primary} />
      </View>
    );
  }

  const needsSetup = Boolean(
    user && !farmsLoading && farms.length === 0 && !userProfile?.setupCompleted,
  );

  return (
    <NavigationContainer>
      <Stack.Navigator
        screenOptions={{
          headerStyle: { backgroundColor: Colors.primary },
          headerTintColor: Colors.white,
          headerTitleStyle: { fontWeight: '700' },
        }}
      >
        {!user ? (
          <Stack.Screen name="Login" component={LoginScreen} options={{ headerShown: false }} />
        ) : needsSetup ? (
          <Stack.Screen
            name="ProfileSetup"
            component={ProfileSetupScreen}
            options={{ title: t('Farmer Profile') }}
          />
        ) : (
          <>
            <Stack.Screen name="MainTabs" component={MainTabs} options={{ headerShown: false }} />
            <Stack.Screen
              name="Weather"
              component={WeatherScreen}
              options={{ headerShown: false }}
            />
            <Stack.Screen
              name="WeeklyForecast"
              component={WeeklyForecastScreen}
              options={{ title: t('Weekly Forecast') }}
            />
            <Stack.Screen
              name="Market"
              component={MarketScreen}
              options={{ title: t('Market Prices') }}
            />
            <Stack.Screen
              name="CropRecommendation"
              component={CropRecommendationScreen}
              options={{ title: 'Crop Recommendations' }}
            />
            <Stack.Screen
              name="Fertilizer"
              component={FertilizerScreen}
              options={{ title: 'Fertilizer Advice' }}
            />
            <Stack.Screen
              name="ProfitAnalyzer"
              component={ProfitAnalyzerScreen}
              options={{ title: t('Profit Analyzer') }}
            />
            <Stack.Screen
              name="ProfileSetup"
              component={ProfileSetupScreen}
              options={{ title: t('Manage Fields') }}
            />
            <Stack.Screen
              name="ManageFarms"
              component={ManageFarmsScreen}
              options={{ title: t('Manage Fields') }}
            />
            <Stack.Screen
              name="EditFarm"
              component={EditFarmScreen}
              options={{ title: 'Edit Field' }}
            />
            <Stack.Screen
              name="EditProfile"
              component={EditProfileScreen}
              options={{ title: t('Edit Profile') }}
            />
            <Stack.Screen
              name="Settings"
              component={SettingsScreen}
              options={{ title: t('Settings') }}
            />
            <Stack.Screen
              name="HelpSupport"
              component={HelpSupportScreen}
              options={{ title: t('Help & Support') }}
            />
            <Stack.Screen
              name="PrivacyPolicy"
              component={PrivacyPolicyScreen}
              options={{ title: t('Privacy Policy') }}
            />
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
};
