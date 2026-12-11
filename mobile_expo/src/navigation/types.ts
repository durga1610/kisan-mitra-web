export type MainTabParamList = {
  Home: undefined;
  Crops: undefined;
  Profile: undefined;
};

export type RootStackParamList = {
  Login: undefined;
  ProfileSetup: { addFieldMode?: boolean } | undefined;
  MainTabs: undefined;
  Weather: undefined;
  WeeklyForecast: undefined;
  Market: undefined;
  CropRecommendation: undefined;
  Fertilizer: undefined;
  ProfitAnalyzer: undefined;
  ManageFarms: undefined;
  EditFarm: { farmId?: string } | undefined;
  EditProfile: undefined;
  Settings: undefined;
  HelpSupport: undefined;
  PrivacyPolicy: undefined;
};
