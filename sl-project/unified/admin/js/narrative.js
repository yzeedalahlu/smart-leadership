/* =====================================================================
   لوحة القيادة المدرسية · القراءة التحليلية التلقائية
   نص عربي يُولَّد بقوالب ثابتة وقواعد حسابية من البيانات المعروضة نفسها
   (دون أي خدمة ذكاء اصطناعي خارجية). القواعد:
   - لا قراءة استنتاجية إذا كان عدد من أتممن القياسين أقل من MIN_N.
   - المسار أو التطبيق لا يدخل المقارنة إلا إذا شمل MIN_GROUP مكتملات أو أكثر.
   - فرق أقل من نقطتين مئويتين (بالقيمة المطلقة) يوصف بالتقارب، لا بالتحسن
     أو الانخفاض.
   - التعادل يُذكر صراحة، ولا يُختار فائز عشوائيًا.
   - يُذكر حجم العينة دائمًا، ويُنبَّه إلى صغرها تحت SMALL، وعبارة أن الارتفاع
     وحده ليس دليلًا سببيًا.
   هذه الحدود قواعد وصفية داخل اللوحة لتجنب الاستنتاج من أعداد قليلة،
   وليست معايير إحصائية رسمية. والأعداد «مشاركات» لا «أشخاص»: المنصة
   بلا حسابات للمستفيدات، فقد تبدأ المستفيدة أكثر من مشاركة.
   تُكتب الأعداد بين قوسين بعد الوصف لتجنب أخطاء مطابقة العدد والمعدود.
   ===================================================================== */
(function (SL) {
 'use strict';
 const A = SL.admin = SL.admin || {};
 const MIN_N = 5, MIN_GROUP = 3, FLAT = 2, STRONG = 80, SMALL = 10;
 // الأرقام بعلامة أو نسبة تُعزل باتجاه يسار-يمين (LRI…PDI) حتى لا تنقلب العلامة داخل النص العربي
 const iso = t => '\u2066' + t + '\u2069';
 const pc = x => x === null ? '—' : iso(String(x) + '%');
 const pts = x => x === null ? '—' : iso((x > 0 ? '+' : '') + x);
 const list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join('، و') + ' و' + a[a.length - 1];
 const near = (a, b) => Math.abs(a - b) < .05;
 const CAVEAT = 'تصف هذه القراءة التغير في نتائج القياسين لدى المجموعة نفسها، ولا يُعد ارتفاع النتائج وحده دليلًا قاطعًا على أن المبادرة هي سبب التغير؛ فقد تسهم عوامل أخرى، مثل الألفة بنمط الأسئلة.';

 function changeKind(d) { return d === null ? 'none' : d >= FLAT ? 'up' : d <= -FLAT ? 'down' : 'flat'; }

 /* s: summary · tracks: byTrack · apps: byApp · N: { track:id→اسم, app:key→اسم } */
 function reading(s, tracks, apps, N) {
  const out = { level: 'ok', change: changeKind(s.diff), paragraphs: [], recs: [], caveat: CAVEAT, sample: s.n };
  if (!s.total) {
   out.level = 'empty';
   out.paragraphs.push('لا توجد مشاركات في المسار والفترة المحددين، فلا تتوفر بيانات للتحليل بعد.');
   return out;
  }
  if (s.n < MIN_N) {
   out.level = 'insufficient';
   out.paragraphs.push(`عدد المشاركات التي اكتمل فيها القياسان القبلي والبعدي (${s.n}) أقل من الحد الأدنى المعتمد في اللوحة للقراءة التحليلية (${MIN_N})، لذلك تُعرض الأرقام دون استنتاجات.`);
   if (s.incomplete) out.recs.push(`متابعة المشاركات غير المكتملة (${s.incomplete}) وتشجيع المستفيدات على إتمام الرحلة والقياس البعدي.`);
   out.recs.push('العودة إلى القراءة التحليلية بعد اكتمال عدد أكبر من المشاركات.');
   return out;
  }
  // 1) التغير في المتوسط
  const base = `في المشاركات المكتملة (${s.n})`;
  if (out.change === 'up') out.paragraphs.push(`ارتفع متوسط النتائج من ${pc(s.avgPre)} في القياس القبلي إلى ${pc(s.avgPost)} في القياس البعدي، بفرق ${pts(s.diff)} نقطة مئوية ${base}.`);
  else if (out.change === 'down') out.paragraphs.push(`انخفض متوسط النتائج من ${pc(s.avgPre)} في القياس القبلي إلى ${pc(s.avgPost)} في القياس البعدي، بفرق ${pts(s.diff)} نقطة مئوية ${base}، وهو ما يستدعي المراجعة.`);
  else out.paragraphs.push(`بقي متوسط النتائج متقاربًا بين القياس القبلي (${pc(s.avgPre)}) والقياس البعدي (${pc(s.avgPost)})، بفرق ${pts(s.diff)} نقطة مئوية ${base}، فلا يظهر تغير واضح.`);
  const parts = [`تحسنت النتائج في بعضها (${s.improved})`];
  parts.push(`وبقيت ثابتة في بعضها (${s.same})` + (s.sameFull ? `، منها ما حقق الدرجة الكاملة في القياسين (${s.sameFull})` : ''));
  parts.push(`وانخفضت في بعضها (${s.declined})`);
  out.paragraphs.push(`وعلى مستوى المشاركات: ${parts.join('، ')}.`);
  if (s.n < SMALL) out.paragraphs.push(`حجم العينة صغير (${s.n})، فتُقرأ هذه النتائج بحذر ولا يُبنى عليها حكم عام.`);

  // 2) المسارات
  const tk = tracks.filter(t => t.n >= MIN_GROUP), small = tracks.filter(t => t.total && t.n < MIN_GROUP);
  let bestTrack = null;
  if (tk.length) {
   const max = Math.max(...tk.map(t => t.diff));
   const top = tk.filter(t => near(t.diff, max));
   if (max >= FLAT) {
    bestTrack = top;
    out.paragraphs.push(top.length > 1
     ? `وتساوى ${list(top.map(t => N.track[t.track]))} في أكبر فرق إيجابي (${pts(max)} نقطة مئوية).`
     : `وسجّل ${N.track[top[0].track]} أكبر فرق إيجابي بين القياسين (${pts(max)} نقطة مئوية، من ${pc(top[0].avgPre)} إلى ${pc(top[0].avgPost)}، والمكتملات فيه ${top[0].n}).`);
   } else out.paragraphs.push('ولم يسجّل أي مسار فرقًا إيجابيًا واضحًا بين القياسين.');
  }
  if (small.length) out.paragraphs.push(`ولم يدخل في مقارنة المسارات ما لم تكتمل فيه ${MIN_GROUP} مشاركات على الأقل: ${list(small.map(t => N.track[t.track]))}.`);

  // 3) التطبيقات
  const ap = apps.filter(a => a.n >= MIN_GROUP);
  let weak = null;
  if (ap.length) {
   const hi = Math.max(...ap.map(a => a.avgPost)), lo = Math.min(...ap.map(a => a.avgPost));
   const tops = ap.filter(a => near(a.avgPost, hi)), lows = ap.filter(a => near(a.avgPost, lo));
   out.paragraphs.push(tops.length > 1
    ? `وتساوى ${list(tops.map(a => N.app[a.app]))} في أعلى متوسط بعدي (${pc(hi)}).`
    : `وحقق تطبيق ${N.app[tops[0].app]} أعلى متوسط في القياس البعدي (${pc(hi)}).`);
   if (ap.length > 1 && !near(hi, lo)) {
    if (lo < STRONG) {
     weak = lows;
     const neg = lows.filter(a => a.diff <= -FLAT);
     out.paragraphs.push(`ويُقترح مزيد من الدعم ${lows.length > 1 ? 'لتطبيقي ' + list(lows.map(a => N.app[a.app])) : 'لتطبيق ' + N.app[lows[0].app]}، إذ سُجّل فيه أدنى متوسط بعدي (${pc(lo)})` + (neg.length ? '، مع انخفاض عن القياس القبلي' : '') + '.');
    } else out.paragraphs.push(`ولا يظهر تطبيق يحتاج إلى دعم واضح؛ فأدنى متوسط بعدي (${pc(lo)}) مرتفع.`);
   }
  }

  // 4) التوصيات المرتبطة بالنتائج
  if (weak) out.recs.push(`تنفيذ ورشة تطبيقية قصيرة عن ${list(weak.map(a => N.app[a.app]))}، مع الرجوع إلى فيديو الشرح وصفحة التطبيق في الكتيب.`);
  if (out.change !== 'up') out.recs.push('مراجعة طريقة تقديم المحتوى ومواءمته مع احتياجات المستفيدات، قبل الحكم على أثر المبادرة.');
  if (s.declined) out.recs.push(`متابعة المشاركات التي انخفضت نتائجها (${s.declined}) بدعم فردي، ومراجعة الأسئلة الأكثر خطأً.`);
  if (bestTrack && bestTrack.length === 1) out.recs.push(`الاطلاع على ممارسات ${N.track[bestTrack[0].track]}، ومشاركة ما يناسب منها مع بقية المسارات.`);
  if (s.incomplete && s.incomplete / s.total >= .15) out.recs.push(`متابعة المشاركات غير المكتملة (${s.incomplete}) وتشجيع المستفيدات على إتمام الرحلة والقياس البعدي.`);
  if (s.completedNoCert) out.recs.push(`متابعة المشاركات المكتملة التي لم تصدر لها شهادة بعد (${s.completedNoCert}).`);
  if (small.length) out.recs.push(`توسيع المشاركة في ${list(small.map(t => N.track[t.track]))} لتصبح النتائج قابلة للتحليل.`);
  out.recs.push('إعادة القياس بعد مدة مناسبة للتحقق من استدامة الأثر.');
  return out;
 }

 /* سطر مختصر لبطاقة قياس الأثر في «نظرة عامة» */
 function short(s) {
  if (!s.total) return 'لا توجد مشاركات في المسار والفترة المحددين.';
  if (s.n < MIN_N) return `اكتمل القياسان في ${s.n} من المشاركات فقط؛ العدد غير كافٍ لقراءة النتائج.`;
  const k = changeKind(s.diff);
  if (k === 'up') return `ارتفع متوسط النتائج ${s.diff} نقطة مئوية بين القياسين، في المشاركات المكتملة (${s.n}).`;
  if (k === 'down') return `انخفض متوسط النتائج ${iso(Math.abs(s.diff))} نقطة مئوية بين القياسين، في المشاركات المكتملة (${s.n}).`;
  return `بقي متوسط النتائج متقاربًا بين القياسين (فرق ${pts(s.diff)})، في المشاركات المكتملة (${s.n}).`;
 }

 A.narrative = { MIN_N, MIN_GROUP, FLAT, STRONG, SMALL, reading, short, changeKind, CAVEAT };
})(window.SL = window.SL || {});
