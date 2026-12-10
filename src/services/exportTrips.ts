import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';

export type ExportResult = 'shared' | 'downloaded' | 'unavailable' | 'failed';

/** Write JSON to a file and open the share sheet (or browser download on web). */
export async function shareJson(filename: string, data: unknown): Promise<ExportResult> {
  const json = JSON.stringify(data, null, 2);

  if (Platform.OS === 'web') {
    try {
      const g: any = globalThis as any;
      const doc = g.document;
      if (!doc || typeof g.Blob === 'undefined' || !g.URL) return 'unavailable';
      const blob = new g.Blob([json], { type: 'application/json' });
      const url = g.URL.createObjectURL(blob);
      const a = doc.createElement('a');
      a.href = url;
      a.download = filename;
      doc.body.appendChild(a);
      a.click();
      a.remove();
      g.URL.revokeObjectURL(url);
      return 'downloaded';
    } catch (e) {
      console.warn('[Export] web failed:', e);
      return 'failed';
    }
  }

  try {
    if (!FileSystem.cacheDirectory) return 'failed';
    const uri = `${FileSystem.cacheDirectory}${filename}`;
    await FileSystem.writeAsStringAsync(uri, json, { encoding: FileSystem.EncodingType.UTF8 });
    if (!(await Sharing.isAvailableAsync())) return 'unavailable';
    await Sharing.shareAsync(uri, {
      mimeType: 'application/json',
      dialogTitle: 'যাত্রার ইতিহাস সংরক্ষণ করুন',
      UTI: 'public.json',
    });
    return 'shared';
  } catch (e) {
    console.warn('[Export] failed:', e);
    return 'failed';
  }
}
