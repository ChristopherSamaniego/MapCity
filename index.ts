import { registerRootComponent } from 'expo';
// Registra la tarea de GPS en segundo plano antes que nada
import './src/captura';

import App from './App';

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(App);
