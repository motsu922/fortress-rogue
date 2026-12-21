import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';

interface ThermalMonitor {
  addListener(event: 'thermal', listener: (data: { level: number }) => void): Promise<PluginListenerHandle>;
}

/** iOS の nominal / fair / serious / critical。温度の読み取りや定期問い合わせはしない。 */
export function watchThermalState(update: (level: number) => void): void {
  if (Capacitor.getPlatform() !== 'ios' || !Capacitor.isPluginAvailable('ThermalMonitor')) return;
  const monitor = registerPlugin<ThermalMonitor>('ThermalMonitor');
  void monitor.addListener('thermal', ({ level }) => update(level)).catch(error => console.warn('ThermalMonitor', error));
}
