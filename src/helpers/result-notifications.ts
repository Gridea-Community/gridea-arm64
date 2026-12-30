import { Notification } from 'electron'
import type { AppLanguage } from './app-language'

const labels = {
  zhHans: ['同步成功', '同步失败，请检查远程配置和网络连接。', '请先完成远程配置再同步。', '本地预览已生成', '预览生成失败'],
  zh_TW: ['同步成功', '同步失敗，請檢查遠端設定和網路連線。', '請先完成遠端設定再同步。', '本機預覽已產生', '預覽產生失敗'],
  en: ['Site synced', 'Sync failed. Check your remote settings and network.', 'Configure the remote before syncing.', 'Local preview ready', 'Preview failed'],
  fr_FR: ['Site synchronisé', 'Échec de la synchronisation. Vérifiez les paramètres distants et le réseau.', 'Configurez la synchronisation distante.', 'Aperçu local prêt', 'Échec de l’aperçu'],
  ru: ['Сайт синхронизирован', 'Ошибка синхронизации. Проверьте настройки и сеть.', 'Настройте синхронизацию.', 'Предпросмотр готов', 'Ошибка предпросмотра'],
  ja_JP: ['同期しました', '同期できません。リモート設定と接続を確認してください。', '先にリモート設定を完了してください。', 'プレビューを生成しました', 'プレビューの生成に失敗しました'],
}

export type ResultKind = 'synced' | 'failed' | 'setup' | 'previewed' | 'previewFailed'
const index = { synced: 0, failed: 1, setup: 2, previewed: 3, previewFailed: 4 }
const active = new Map<string, Notification>()

export function notifyResult(folder: string, name: string, kind: ResultKind, language: AppLanguage, focus: () => void) {
  // Never put deployment errors, paths, credentials or article content on the lock screen.
  try {
    if (!Notification.isSupported()) return
    const key = (kind.startsWith('preview') ? 'preview:' : 'sync:') + folder
    const previous = active.get(key)
    const notification = new Notification({
      title: name || 'Gridea',
      body: labels[language === 'zh_HK' ? 'zh_TW' : language][index[kind]],
      silent: false,
    })
    let timer: ReturnType<typeof setTimeout> | undefined
    const clear = () => {
      clearTimeout(timer)
      if (active.get(key) === notification) active.delete(key)
    }
    notification.once('close', clear)
    notification.once('failed', clear)
    notification.once('click', () => {
      if (active.get(key) === notification) focus()
      clear()
    })
    previous?.close()
    active.set(key, notification)
    notification.show()
    // macOS controls alert style per app. Only dismiss successful results ourselves.
    if (kind === 'synced' || kind === 'previewed') {
      timer = setTimeout(() => {
        if (active.get(key) === notification) notification.close()
        clear()
      }, 4000)
      timer.unref()
    }
  } catch { /* Notification availability must not affect publication or preview. */ }
}
