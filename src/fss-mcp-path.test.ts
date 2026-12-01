import {describe,it,expect} from 'vitest'
import {Server} from '@modelcontextprotocol/sdk/server/index.js'
import {Client} from '@modelcontextprotocol/sdk/client/index.js'
import {InMemoryTransport} from '@modelcontextprotocol/sdk/inMemory.js'
import {registerTools,findToolOversizedArg} from './tool-registry.js'
import {DEFAULT_EXECUTION_LIMITS} from './lib/execution-limits.js'
import type {LawApiClient} from './lib/api-client.js'
const row=(label:string,code:string,value:string)=>[{value:label},{value,dart_code:code}]
const filing=(n=3000)=>({mode:'filing_review',version:'20260930',instrument:'CB',rcept_no:'20261116002211',source_file:'fixture.xml',table_index:2,rows:[row('1. 사채의 종류','PL_KND','사모 전환사채'),row('전환가액 조정에 관한 사항','EXE_REG','가'.repeat(n))]})
async function call(params:Record<string,unknown>,limit=50000,name='execute_tool'){
 const s=new Server({name:'fss-test',version:'1'},{capabilities:{tools:{}}});registerTools(s,{} as LawApiClient,{...DEFAULT_EXECUTION_LIMITS,maxToolResponseChars:limit});const [a,b]=InMemoryTransport.createLinkedPair();const c=new Client({name:'test',version:'1'});await Promise.all([s.connect(a),c.connect(b)]);try {const r=await c.callTool({name,arguments:name==='execute_tool'?{tool_name:'fss_disclosure_form',params}:params});return r as {isError?:boolean;content:{text:string}[]}}finally{await c.close();await s.close()}
}
describe('FSS actual MCP registry route',()=>{
 it('accepts long DART clause through execute_tool',async()=>{const r=await call(filing());expect(r.isError).toBeFalsy();expect(JSON.parse(r.content[0].text).fields.find((x:{code:string})=>x.code==='EXE_REG').evidence[0].value.length).toBe(3000)})
 it('accepts long DART clause through direct compatibility route',async()=>{expect((await call(filing(),50000,'fss_disclosure_form')).isError).toBeFalsy()})
 it('rejects excessive table cell before handler',async()=>{const r=await call(filing(24001));expect(r.isError).toBe(true);expect(r.content[0].text).toContain('24000')})
 it('checks nested comparison and integration paths',()=>{expect(findToolOversizedArg('fss_disclosure_form',{before:filing(3000),after:filing(24001)})).toContain('after.rows');expect(findToolOversizedArg('execute_tool',{tool_name:'fss_disclosure_form',params:{filing:filing(24001)}})).toContain('filing.rows')})
 it('allows correction header within specific bound',()=>{expect(findToolOversizedArg('fss_disclosure_form',{lineage:{records:[{header_excerpt:'가'.repeat(12000)}]}})).toBeNull();expect(findToolOversizedArg('fss_disclosure_form',{records:[{header_excerpt:'가'.repeat(12001)}]})).toContain('12000')})
 it('preserves general search limit and disallows unrelated value exception',()=>{expect(findToolOversizedArg('search_law',{query:'가'.repeat(2001)})).not.toBeNull();expect(findToolOversizedArg('fss_disclosure_form',{other:{value:'가'.repeat(2001)}})).not.toBeNull()})
 it('rejects aggregate excessive input and deep nesting',()=>{expect(findToolOversizedArg('fss_disclosure_form',{rows:Array.from({length:20},()=>[{value:'가'.repeat(24000)}])})).toContain('total text');let deep:unknown='a';for(let i=0;i<18;i++)deep={child:deep};expect(findToolOversizedArg('fss_disclosure_form',deep)).toContain('complexity')})
 it('returns parseable failure instead of truncated success',async()=>{const r=await call(filing(),1024);expect(r.isError).toBe(true);expect(JSON.parse(r.content[0].text)).toMatchObject({status:'RESPONSE_LIMIT_EXCEEDED',complianceDetermined:false})})
})
