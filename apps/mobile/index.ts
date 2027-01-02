import { registerRootComponent } from 'expo'
// An offline build has a separate entry point and no login or account restoration.
const App =
  process.env.EXPO_PUBLIC_EDITION === 'experience'
    ? require('./src/experience/Experience').default
    : require('./App').default
registerRootComponent(App)
