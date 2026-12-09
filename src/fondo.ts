// Con la app cerrada, el teléfono la despierta de vez en cuando para revisar si cambió la contingencia y
// avisar si ya no circulas. Android: más o menos cada 15 min (WorkManager). iPhone: cuando iOS decide,
// casi siempre de noche o cargando (BGTaskScheduler); por eso además hay recordatorios programados.
// Debe importarse al arrancar (index.ts). Si la app instalada no trae la parte nativa, no hace nada.

import { requireOptionalNativeModule } from 'expo';
import * as TaskManager from 'expo-task-manager';
import { avisarCircula } from './datos/circula';

const TAREA = 'mapcity-revisar-circula';

const BackgroundTask: typeof import('expo-background-task') | null = requireOptionalNativeModule('ExpoBackgroundTask')
  ? // eslint-disable-next-line @typescript-eslint/no-require-imports
    require('expo-background-task')
  : null;

if (BackgroundTask)
  TaskManager.defineTask(TAREA, async () => {
    try {
      await avisarCircula(0);
      return BackgroundTask.BackgroundTaskResult.Success;
    } catch {
      return BackgroundTask.BackgroundTaskResult.Failed;
    }
  });

export async function activarFondo(): Promise<void> {
  if (!BackgroundTask) return;
  if ((await BackgroundTask.getStatusAsync()) !== BackgroundTask.BackgroundTaskStatus.Available) return;
  await BackgroundTask.registerTaskAsync(TAREA, { minimumInterval: 15 });
}
