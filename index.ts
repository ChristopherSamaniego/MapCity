import { registerRootComponent } from 'expo';
// Registra las tareas en segundo plano antes que nada
import './src/captura';
import { mandarFallas, vigilarFallas } from './src/datos/errores';
import { activarFondo } from './src/fondo';
import { protegida } from './src/ui/proteccion';

import App from './App';

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
vigilarFallas();
registerRootComponent(protegida(App));
mandarFallas();
activarFondo().catch(() => undefined);
