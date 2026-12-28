import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { parse, compileScript, compileTemplate } from '@vue/compiler-sfc'
import { serviceGroups, additionalServices } from '../src/content.js'
import { serviceGuideNavigation } from '../src/service-guide-navigation.js'
import { serviceBySlug } from '../src/service-routes.js'
const categories = [...serviceGroups.map(g => g.items), additionalServices]
const names = categories.flat()
test('all service routes link only to existing, distinct destinations in both languages', () => {
  for (const locale of ['fa', 'en']) for (const group of categories) for (const title of group) {
    const {related,category} = serviceGuideNavigation(title, names, group, locale)
    const links = [...related,...category]
    assert.ok(links.length >= 1, title)
    assert.equal(new Set(links.map(l=>l.name)).size, links.length)
    for (const l of links) {
      assert.notEqual(l.name, title)
      assert.equal(serviceBySlug(l.href.split('/').filter(Boolean).at(-1), names), l.name)
      assert.equal(l.href.startsWith('/en/'), locale === 'en')
    }
  }
})
test('forging routes to quality control and testing services', () => {
  const title='فورجینگ سر‌به‌سر میلگرد'
  const result=serviceGuideNavigation(title,names,categories.find(g=>g.includes(title)))
  assert.deepEqual(result.related.map(x=>x.name), ['آزمایش مصالح ساختمانی','کنترل و بازرسی جوش','آزمایش‌های کارگاهی'])
})
test('direct-only form and service components compile', () => {
  for (const file of ['ForgingEstimator','ServiceGuideContent','ServiceDetailPage','ServicesPage']) {
    const filename=`src/components/services/${file}.vue`
    const source=fs.readFileSync(filename,'utf8')
    const {descriptor,errors}=parse(source,{filename});assert.deepEqual(errors,[])
    const script=compileScript(descriptor,{id:file});const tpl=compileTemplate({source:descriptor.template.content,filename,id:file,compilerOptions:{bindingMetadata:script.bindings}})
    assert.deepEqual(tpl.errors,[])
    if(file==='ForgingEstimator') {
      assert.match(descriptor.scriptSetup.content,/mode: 'direct'/)
      assert.match(descriptor.template.content,/v-model="item.count"/)
      assert.doesNotMatch(source,/form\.(mode|floors|levels)|item\.(members|bars)|value="floors"/)
    }
  }
})
