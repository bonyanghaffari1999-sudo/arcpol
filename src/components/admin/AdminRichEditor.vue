<script setup>
import { ref } from 'vue'
import { TableKit } from '@tiptap/extension-table'
import { TaskItem, TaskList } from '@tiptap/extension-list'
import TextAlign from '@tiptap/extension-text-align'
import { mapEditorItems } from '@nuxt/ui/utils/editor'
import AdminImagePicker from './AdminImagePicker.vue'
import { safeRichImage, safeRichLink } from '../../rich-content-policy.js'
import '../../styles/rich-content.css'

const props = defineProps({
  modelValue: { type: String, default: '' },
  uploadImage: { type: Function, default: null },
  allowImages: { type: Boolean, default: true },
  label: { type: String, default: 'متن' },
  direction: { type: String, default: 'rtl' },
})
const emit = defineEmits(['update:modelValue'])
const extensions = [TableKit, TaskList, TaskItem.configure({ nested: true }), TextAlign.configure({ types: ['heading', 'paragraph'] })]
const starterKit = { heading: { levels: [2, 3, 4] }, link: { openOnClick: false } }
const linkOpen = ref(false), imageOpen = ref(false), linkUrl = ref(''), linkText = ref('')
const imagePath = ref(''), imageAlt = ref(''), error = ref(''), uploading = ref(false)
const hoveredBlock = ref(null), replacingImage = ref(false)
const emojis = [
  ['لبخند', 'smile', '🙂'], ['شاد', 'happy', '😊'], ['تشکر', 'thanks', '🙏'],
  ['تأیید', 'check', '✅'], ['ستاره', 'star', '⭐'], ['ایده', 'bulb', '💡'],
  ['یادداشت', 'memo', '📝'], ['هدف', 'target', '🎯'], ['ساختمان', 'building', '🏗️'],
  ['هشدار', 'warning', '⚠️'], ['پوشه', 'folder', '📁'], ['تقویم', 'calendar', '📅'],
].map(([name, shortcode, emoji]) => ({ name, shortcodes: [shortcode], emoji }))
let activeEditor = null, selection = null
const tableHandler = {
  canExecute: (editor) => editor.can().insertTable({ rows: 3, cols: 3 }),
  execute: (editor) => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }),
  isActive: (editor) => editor.isActive('table'),
}
const handlers = {
  table: tableHandler,
  imageUpload: {
    canExecute: () => props.allowImages,
    isActive: (editor) => editor.isActive('image'),
    execute: (editor) => { openImage(editor); return editor.chain() },
  },
}
const tooltip = (text) => ({ text })
const mark = (name, icon, label) => ({ kind: 'mark', mark: name, icon: 'i-lucide-' + icon, tooltip: tooltip(label), 'aria-label': label })
const headings = [{ type: 'label', label: 'نوع متن' },
  { kind: 'paragraph', label: 'پاراگراف', icon: 'i-lucide-type' },
  ...[2, 3, 4].map((level, i) => ({ kind: 'heading', level, label: 'تیتر ' + (i + 1).toLocaleString('fa-IR'), icon: 'i-lucide-heading-' + level }))]
const toolbar = [
  [{ kind: 'undo', icon: 'i-lucide-undo', tooltip: tooltip('واگرد') }, { kind: 'redo', icon: 'i-lucide-redo', tooltip: tooltip('انجام دوباره') }],
  [{ label: 'نوع متن', trailingIcon: 'i-lucide-chevron-down', items: headings }],
  [mark('bold', 'bold', 'پررنگ'), mark('italic', 'italic', 'مورب'), mark('underline', 'underline', 'زیرخط'), mark('strike', 'strikethrough', 'خط‌خورده'), mark('code', 'code', 'کد درون متن')],
  [{ kind: 'bulletList', icon: 'i-lucide-list', tooltip: tooltip('فهرست نشانه‌دار') }, { kind: 'orderedList', icon: 'i-lucide-list-ordered', tooltip: tooltip('فهرست شماره‌دار') },
    { kind: 'taskList', icon: 'i-lucide-list-checks', tooltip: tooltip('فهرست کارها') }],
  [{ kind: 'blockquote', icon: 'i-lucide-text-quote', tooltip: tooltip('نقل‌قول') }, { kind: 'codeBlock', icon: 'i-lucide-square-code', tooltip: tooltip('بلوک کد') },
    { kind: 'horizontalRule', icon: 'i-lucide-minus', tooltip: tooltip('خط جداکننده') }],
  [{ kind: 'textAlign', align: 'right', icon: 'i-lucide-align-right', tooltip: tooltip('راست‌چین') },
    { kind: 'textAlign', align: 'center', icon: 'i-lucide-align-center', tooltip: tooltip('وسط‌چین') },
    { kind: 'textAlign', align: 'left', icon: 'i-lucide-align-left', tooltip: tooltip('چپ‌چین') }],
  [{ slot: 'link', icon: 'i-lucide-link', tooltip: tooltip('پیوند') },
    { kind: 'table', icon: 'i-lucide-table', tooltip: tooltip('درج جدول') }],
]
const bubble = [[mark('bold', 'bold', 'پررنگ'), mark('italic', 'italic', 'مورب'), mark('underline', 'underline', 'زیرخط'), mark('strike', 'strikethrough', 'خط‌خورده'), { slot: 'link', icon: 'i-lucide-link', tooltip: tooltip('پیوند') }]]
const suggestions = [
  { kind: 'paragraph', label: 'پاراگراف', icon: 'i-lucide-type' },
  ...headings.slice(1), { kind: 'bulletList', label: 'فهرست نشانه‌دار', icon: 'i-lucide-list' },
  { kind: 'orderedList', label: 'فهرست شماره‌دار', icon: 'i-lucide-list-ordered' },
  { kind: 'taskList', label: 'فهرست کارها', icon: 'i-lucide-list-checks' },
  { kind: 'blockquote', label: 'نقل‌قول', icon: 'i-lucide-text-quote' },
  { kind: 'codeBlock', label: 'بلوک کد', icon: 'i-lucide-square-code' },
  { kind: 'table', label: 'جدول', icon: 'i-lucide-table' },
  ...(props.allowImages ? [{ kind: 'imageUpload', label: 'تصویر', icon: 'i-lucide-image' }] : []),
  { kind: 'horizontalRule', label: 'خط جداکننده', icon: 'i-lucide-minus' },
]
const blockTypes = [
  { kind: 'paragraph', label: 'پاراگراف', icon: 'i-lucide-type' },
  ...headings.slice(2),
  { kind: 'bulletList', label: 'فهرست نشانه‌دار', icon: 'i-lucide-list' },
  { kind: 'orderedList', label: 'فهرست شماره‌دار', icon: 'i-lucide-list-ordered' },
  { kind: 'taskList', label: 'فهرست کارها', icon: 'i-lucide-list-checks' },
  { kind: 'blockquote', label: 'نقل‌قول', icon: 'i-lucide-text-quote' },
  { kind: 'codeBlock', label: 'بلوک کد', icon: 'i-lucide-square-code' },
]
function blockMenu(editor) {
  const pos = hoveredBlock.value?.pos
  const node = pos == null ? null : editor.state.doc.nodeAt(pos)
  if (!node) return []
  const items = [[{ type: 'label', label: 'ابزار بلوک' }]]
  if (node.isTextblock) items.push([
    { label: 'تبدیل به', icon: 'i-lucide-repeat-2', children: blockTypes.map((item) => ({
      label: item.label, icon: item.icon, onSelect: () => {
        const command = mapEditorItems(editor, [item])[0]
        editor.chain().focus().setTextSelection(pos + 1).run()
        command.onSelect?.()
      },
    })) },
    { kind: 'clearFormatting', pos, label: 'پاک کردن قالب‌بندی', icon: 'i-lucide-rotate-ccw' },
  ])
  items.push([{ kind: 'duplicate', pos, label: 'تکثیر بلوک', icon: 'i-lucide-copy' },
    { label: 'کپی متن', icon: 'i-lucide-clipboard', onSelect: () => navigator.clipboard?.writeText(node.textContent).catch(() => { error.value = 'کپی متن انجام نشد.' }) }],
  [{ kind: 'moveUp', pos, label: 'انتقال به بالا', icon: 'i-lucide-arrow-up' },
    { kind: 'moveDown', pos, label: 'انتقال به پایین', icon: 'i-lucide-arrow-down' }],
  [{ kind: 'delete', pos, label: 'حذف بلوک', icon: 'i-lucide-trash' }])
  return mapEditorItems(editor, items, handlers)
}
function insertBlock(editor, onClick) {
  const node = onClick()
  if (node) editor.chain().focus().insertContentAt(node.pos + editor.state.doc.nodeAt(node.pos).nodeSize,
    { type: 'paragraph', content: [{ type: 'text', text: '/' }] }).run()
}
const tableActions = (editor) => {
  const action = (label, icon, command, disabled = false) => ({
    icon: 'i-lucide-' + icon, tooltip: tooltip(label), 'aria-label': label, disabled,
    onClick: () => editor.chain().focus()[command]().run(),
  })
  return [[action('افزودن ردیف بالا', 'rows-3', 'addRowBefore'), action('افزودن ردیف پایین', 'list-plus', 'addRowAfter'),
    action('افزودن ستون راست', 'columns-3', 'addColumnBefore'), action('افزودن ستون چپ', 'columns-2', 'addColumnAfter')],
  [action('ادغام سلول‌ها', 'combine', 'mergeCells', !editor.can().mergeCells()),
    action('جدا کردن سلول', 'split', 'splitCell', !editor.can().splitCell()), action('تغییر سرستون', 'table-rows-split', 'toggleHeaderRow')],
  [action('حذف ردیف', 'rows', 'deleteRow'), action('حذف ستون', 'columns', 'deleteColumn'), action('حذف جدول', 'trash', 'deleteTable')]]
}
function remember(editor) {
  activeEditor = editor
  const { from, to } = editor.state.selection
  selection = { from, to }
  error.value = ''
}
function openLink(editor) {
  remember(editor)
  linkUrl.value = editor.getAttributes('link').href || ''
  linkText.value = editor.state.doc.textBetween(selection.from, selection.to, ' ')
  linkOpen.value = true; imageOpen.value = false
}
function insertLink() {
  const href = linkUrl.value.trim()
  if (!safeRichLink(href)) { error.value = 'نشانی پیوند معتبر وارد کنید.'; return }
  if (!activeEditor || !selection) return
  const chain = activeEditor.chain().focus().setTextSelection(selection)
  if (selection.from === selection.to) {
    chain.insertContent({ type: 'text', text: linkText.value.trim() || href, marks: [{ type: 'link', attrs: { href } }] }).run()
  } else chain.extendMarkRange('link').setLink({ href }).run()
  linkOpen.value = false
}
function removeLink() {
  if (activeEditor && selection) activeEditor.chain().focus().setTextSelection(selection).extendMarkRange('link').unsetLink().run()
  linkOpen.value = false
}
function openImage(editor) {
  remember(editor)
  const selected = editor.state.selection.node
  replacingImage.value = selected?.type.name === 'image'
  imagePath.value = replacingImage.value ? selected.attrs.src : ''
  imageAlt.value = replacingImage.value ? selected.attrs.alt || '' : ''
  imageOpen.value = true; linkOpen.value = false
}
async function upload(event) {
  const file = event.target.files?.[0]; event.target.value = ''
  if (!file || !props.uploadImage) return
  uploading.value = true; error.value = ''
  try { imagePath.value = await props.uploadImage(file) }
  catch (e) { error.value = e.message || 'بارگذاری تصویر انجام نشد.' }
  finally { uploading.value = false }
}
function insertImage() {
  if (!safeRichImage(imagePath.value) || !imageAlt.value.trim()) { error.value = 'تصویر عمومی و متن جایگزین را وارد کنید.'; return }
  if (activeEditor && selection) {
    if (replacingImage.value) activeEditor.chain().focus().setNodeSelection(selection.from).updateAttributes('image', { src: imagePath.value, alt: imageAlt.value.trim() }).run()
    else activeEditor.chain().focus().setTextSelection(selection).setImage({ src: imagePath.value, alt: imageAlt.value.trim() }).run()
  }
  imageOpen.value = false
}
</script>

<template>
  <div class="rich-editor" :dir="direction" :lang="direction === 'rtl' ? 'fa' : 'en'">
    <div class="rich-editor-label"><strong>{{ label }}</strong><small>برای درج سریع، / را تایپ کنید.</small></div>
    <UEditor v-slot="{ editor }" :model-value="modelValue" content-type="html" :extensions="extensions"
      :starter-kit="starterKit" :handlers="handlers" :mention="false" :image="allowImages" :text-direction="direction"
      :placeholder="direction === 'rtl' ? 'متن فارسی را اینجا بنویسید…' : 'متن انگلیسی را اینجا بنویسید…'" :editor-props="{ attributes: { dir: direction, lang: direction === 'rtl' ? 'fa' : 'en', 'aria-label': label, class: 'rich-content' } }"
      @update:model-value="emit('update:modelValue', $event)">
      <div class="rich-toolbar-line">
        <UEditorToolbar :editor="editor" :items="toolbar" class="rich-toolbar">
          <template #link><UButton icon="i-lucide-link" color="neutral" variant="ghost" aria-label="ویرایش پیوند" @mousedown.prevent @click="openLink(editor)" /></template>
        </UEditorToolbar>
        <UButton v-if="allowImages" icon="i-lucide-image" color="neutral" variant="ghost" aria-label="درج تصویر" @mousedown.prevent @click="openImage(editor)" />
      </div>
      <UEditorToolbar :editor="editor" :items="bubble" layout="bubble" :should-show="({ editor, view, state }) => view.hasFocus() && !state.selection.empty && !editor.isActive('image')">
        <template #link><UButton icon="i-lucide-link" color="neutral" variant="ghost" aria-label="ویرایش پیوند" @mousedown.prevent @click="openLink(editor)" /></template>
      </UEditorToolbar>
      <UEditorToolbar :editor="editor" :items="tableActions(editor)" layout="bubble"
        :should-show="({ editor, view }) => view.hasFocus() && editor.isActive('table')" />
      <UEditorToolbar v-if="allowImages" :editor="editor" layout="bubble"
        :items="[[{ label: 'ویرایش تصویر', icon: 'i-lucide-image', onClick: () => openImage(editor) },
          { label: 'حذف تصویر', icon: 'i-lucide-trash', onClick: () => editor.chain().focus().deleteSelection().run() }]]"
        :should-show="({ editor, view }) => view.hasFocus() && editor.isActive('image')" />
      <UEditorEmojiMenu :editor="editor" :items="emojis" :limit="12" />
      <UEditorSuggestionMenu :editor="editor" :items="suggestions" />
      <UEditorDragHandle v-slot="{ ui, onClick }" :editor="editor"
        :options="{ placement: direction === 'rtl' ? 'right-start' : 'left-start' }"
        @hover="hoveredBlock = $event" @node-change="hoveredBlock = $event">
        <UButton :class="ui.handle()" icon="i-lucide-plus" color="neutral" variant="ghost" size="xs"
          aria-label="افزودن بلوک" @click.stop="insertBlock(editor, onClick)" />
        <UDropdownMenu :modal="false" :items="blockMenu(editor)" :content="{ side: direction === 'rtl' ? 'left' : 'right' }"
          @update:open="editor.chain().setMeta('lockDragHandle', $event).run()">
          <UButton :class="ui.handle()" icon="i-lucide-grip-vertical" color="neutral" variant="ghost" size="xs" aria-label="ابزار بلوک" />
        </UDropdownMenu>
      </UEditorDragHandle>
    </UEditor>
    <div v-if="linkOpen" class="rich-editor-panel">
      <label>نشانی پیوند<input v-model="linkUrl" dir="ltr" placeholder="https://…" @keydown.enter.prevent="insertLink"></label>
      <label>متن پیوند<input v-model="linkText" :readonly="Boolean(selection && selection.from !== selection.to)"></label>
      <div><UButton @click="insertLink">درج پیوند</UButton> <UButton color="neutral" variant="outline" @click="removeLink">حذف پیوند</UButton> <UButton color="neutral" variant="ghost" @click="linkOpen = false">بستن</UButton></div>
    </div>
    <div v-if="imageOpen" class="rich-editor-panel">
      <AdminImagePicker label="انتخاب از کتابخانهٔ عمومی" :current-path="imagePath" @select="imagePath = $event" />
      <label v-if="uploadImage">بارگذاری تصویر عمومی<input type="file" accept="image/jpeg,image/png,image/webp,image/avif" :disabled="uploading" @change="upload"></label>
      <label>مسیر تصویر<input v-model="imagePath" dir="ltr"></label>
      <label>متن جایگزین تصویر<input v-model="imageAlt" maxlength="300"></label>
      <div><UButton :disabled="uploading" @click="insertImage">درج تصویر</UButton> <UButton color="neutral" variant="ghost" @click="imageOpen = false">بستن</UButton></div>
    </div>
    <p v-if="error" class="rich-editor-error" role="alert">{{ error }}</p>
  </div>
</template>

<style scoped>
.rich-editor { border: 1px solid var(--ui-border); border-radius: .75rem; background: var(--ui-bg); color: var(--ui-text); min-width: 0; }
.rich-editor-label { display: flex; flex-wrap: wrap; justify-content: space-between; gap: .5rem; padding: .8rem 1rem; }
.rich-editor-label small { color: var(--ui-text-muted); }
.rich-toolbar-line { display: flex; flex-wrap: wrap; align-items: center; border-block: 1px solid var(--ui-border); padding: .35rem; }
.rich-toolbar { flex-wrap: wrap; }
.rich-editor :deep(.tiptap) { min-height: 19rem; padding: 1.25rem 2rem; outline: none; line-height: 2; overflow-wrap: anywhere; }
.rich-editor[dir="rtl"] :deep(.tiptap) { padding-inline-start: 4.25rem; }
.rich-editor[dir="ltr"] :deep(.tiptap) { padding-inline-start: 4.25rem; }
.rich-editor-panel { padding: 1rem; display: grid; gap: .7rem; border-block-start: 1px solid var(--ui-border); }
.rich-editor-panel label { display: grid; gap: .3rem; }
.rich-editor-panel input { border: 1px solid var(--ui-border); padding: .5rem; border-radius: .35rem; }
.rich-editor-error { color: var(--ui-error); padding: .5rem 1rem; }
@media (max-width: 640px) {
  .rich-editor :deep(.tiptap) { padding: 1rem; }
  .rich-editor[dir] :deep(.tiptap) { padding-inline-start: 2.75rem; }
}
</style>
