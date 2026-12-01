/** Cross-check supplied filing, lineage, option allocation and issue-date ownership evidence.
 * No attestation of source authenticity, legal scope, calendar or beneficial ownership. */
import {z} from 'zod'
import {normalizeDate} from './applicable-law.js'
import {MezzanineFilingReviewSchema,reviewMezzanineFiling} from './fss-cb-filing-review.js'
import {FilingLineageSchema,reviewFilingLineage} from './fss-filing-lineage.js'
import {OptionReviewSchema,reviewOptions} from './fss-option-review.js'
const date=z.string().regex(/^\d{8}$/).refine(x=>normalizeDate(x)===x)
const count=z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER)
const holder=z.object({actor:z.string().trim().min(1).max(60),role:z.enum(['maximum_shareholder','related_party','other','unknown']),owned_shares:count,source_ref:z.string().trim().min(1).max(500)}).strict()
const ownership=z.object({issuer_code:z.string().regex(/^\d{8}$/),issue_sequence:z.string().regex(/^\d{1,12}$/),as_of:date,outstanding_shares:count.min(1),source_ref:z.string().trim().min(1).max(500),holders:z.array(holder).min(1).max(100)}).strict()
export const IntegratedReviewSchema=z.object({mode:z.literal('integrated_review'),filing:MezzanineFilingReviewSchema,lineage:FilingLineageSchema,option:OptionReviewSchema.optional(),issue_date:date.optional(),issue_date_source:z.string().trim().min(1).max(500).optional(),ownership:ownership.optional(),allocation_basis:z.enum(['proportion_of_total_underlying_shares','unknown']).default('unknown')}).strict()
export function reviewIntegrated(p:z.infer<typeof IntegratedReviewSchema>){
 const f=reviewMezzanineFiling(p.filing),l=reviewFilingLineage(p.lineage)
 const seq=p.filing.rows.flatMap(r=>r.filter(c=>(c.dart_code==='SEQ_NO'||c.unit==='SEQ_NO')&&r.some(x=>!x.dart_code&&!x.unit&&x.value.trim()==='회차')))
 if(seq.length!==1||(seq[0].dart_code&&seq[0].unit&&seq[0].dart_code!==seq[0].unit)||seq[0].value.trim()!==l.issueSequence||f.instrument!==l.instrument)throw new RangeError('Filing instrument or issue sequence mismatch')
 const rec=p.lineage.records.find(r=>r.rcept_no===f.rceptNo)
 const bound=!!rec&&rec.issue_sequence===l.issueSequence&&!!f.sourceSha256&&rec.source_sha256===f.sourceSha256&&rec.source_file===f.sourceFile
 const blockers:string[]=[]
 if(!bound)blockers.push('FILING_SOURCE_BINDING_NOT_ESTABLISHED')
 if(l.latestSuppliedCandidate!==f.rceptNo)blockers.push('LATEST_SUPPLIED_CANDIDATE_NOT_ESTABLISHED')
 if(p.filing.instrument==='EB')blockers.push('CB_BW_RULE_NOT_MAPPED_FOR_EB')
 const o=p.option?reviewOptions(p.option):null
 if(p.option){const s=p.option.source;if(p.option.instrument!==f.instrument||p.option.issuer_code!==l.issuerCode||p.option.issue_sequence!==l.issueSequence||s.rcept_no!==f.rceptNo||s.source_file!==f.sourceFile||!s.source_sha256||s.source_sha256!==f.sourceSha256)blockers.push('OPTION_SOURCE_BINDING_NOT_ESTABLISHED');if(s.column==='before'||s.scope!=='purchase_allocation'||!o?.after.allocationListParsed)blockers.push('PURCHASE_ALLOCATION_NOT_ESTABLISHED')}
 else blockers.push('OPTION_EVIDENCE_MISSING')
 if(p.allocation_basis!=='proportion_of_total_underlying_shares')blockers.push('ALLOCATION_DENOMINATOR_NOT_ESTABLISHED')
 const h=p.ownership
 if(!p.issue_date||!p.issue_date_source||!h||h.as_of!==p.issue_date||h.issuer_code!==l.issuerCode||h.issue_sequence!==l.issueSequence||p.issue_date>l.asOf)blockers.push('ISSUE_DATE_OWNERSHIP_NOT_ESTABLISHED')
 const payment=f.fields.find(x=>x.code==='PYM_DT')
 const paymentDate=payment?.state==='VALUE_PRESENT'?normalizeDate(payment.evidence[0].value.trim()):null
 const paymentUnit=payment?.evidence[0]?.unitValue
 if(!paymentDate||(paymentUnit&&normalizeDate(paymentUnit)!==paymentDate))blockers.push('PAYMENT_DATE_NOT_ESTABLISHED')
 else if(p.issue_date&&paymentDate!==p.issue_date)blockers.push('ISSUE_PAYMENT_DATE_MISMATCH_REVIEW')
 if(h&&(new Set(h.holders.map(x=>x.actor)).size!==h.holders.length||h.holders.some(x=>x.owned_shares>h.outstanding_shares)||h.holders.reduce((n,x)=>n+BigInt(x.owned_shares),0n)>BigInt(h.outstanding_shares)))blockers.push('INCONSISTENT_OWNERSHIP_COUNTS')
 const sharesField=f.fields.find(x=>x.code==='STK_CNT');const value=sharesField?.state==='VALUE_PRESENT'?sharesField.evidence[0].value.trim():''
 const shares=/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(value)?BigInt(value.replace(/,/g,'')):0n
 if(shares<=0n)blockers.push('UNDERLYING_SHARES_NOT_ESTABLISHED')
 const actors=o?.after.allocations.map(a=>{const owner=h?.holders.find(x=>x.actor===a.actor);const base={actor:a.actor,allocationPercent:a.percent,role:owner?.role??'unknown',ownershipSource:owner?.source_ref??null,allocationEvidence:a.evidence}
  if(blockers.length||!h||!owner||!['maximum_shareholder','related_party'].includes(owner.role))return {...base,status:owner?.role==='other'&&!blockers.length?'NOT_IN_SUPPLIED_RESTRICTED_ROLE':'SCREEN_BLOCKED',individualShareCapFloor:null,allocationSharesFloor:null}
  const denominator=BigInt(h.outstanding_shares),owned=BigInt(owner.owned_shares),units=BigInt(a.units),scale=1000000n
  return {...base,status:units*denominator>owned*scale?'REVIEW_ABOVE_PROPORTIONAL_SCREEN':'WITHIN_PROPORTIONAL_SCREEN',individualShareCapFloor:(shares*owned/denominator).toString(),allocationSharesFloor:(shares*units/scale).toString(),ownershipFraction:{numerator:owned.toString(),denominator:denominator.toString()}}
 })??[]
 return {status:'SUPPLIED_INTEGRATED_REVIEW_ONLY',issuerCode:l.issuerCode,issueSequence:l.issueSequence,instrument:f.instrument,receipt:f.rceptNo,formNo:f.formNo,issueDate:p.issue_date??null,issueDateSource:p.issue_date_source??null,ownershipSource:h?.source_ref??null,filingSourceBindingMatched:bound,latestSuppliedCandidate:l.latestSuppliedCandidate,blockers,actors,filingChecks:f.checks,fieldStates:f.fields.map(x=>({code:x.code,state:x.state})),lineage:{candidates:l.candidates.map(x=>x.receipt),excluded:l.excluded.map(x=>x.receipt),unresolved:l.unresolved.map(x=>x.receipt)},optionEvidence:o?.after.source??null,sourceAttested:false,issuerIdentityVerified:false,ownershipVerified:false,latestCorrectionVerified:false,applicabilityVerified:false,complianceDetermined:false,note:'제공 자료 간 일치 및 비례 산술만 검토. 개인별 실소유, 옵션 분모 및 행사 누계, 실제 발행일과 적용 법령, 계약 전문·정정 목록 완전성 별도 확인.'}
}
