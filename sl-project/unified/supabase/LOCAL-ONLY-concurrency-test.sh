#!/usr/bin/env bash
# =====================================================================
# للاختبار المحلي فقط — لا يُشغَّل على Supabase
# اختبار الطلبات المتزامنة الحقيقية (جلسات منفصلة)، وهو ما لا يمكن
# داخل معاملة واحدة في 002_security_tests.sql:
#   1) عشرون طلب إصدار شهادة متزامنًا للرحلة نفسها ← شهادة سارية واحدة ورقم واحد
#   2) عشرون طلب اعتماد قبلي متزامنًا بإجابات مختلفة ← يُعتمد واحد فقط
#   3) عشرون طلب إقرار متزامنًا ← وقت إقرار واحد لا يتغير
# الاستخدام: PGHOST=/tmp PGPORT=54329 ./LOCAL-ONLY-concurrency-test.sh
# يكتب بيانات افتراضية في القاعدة المحلية (قاعدة اختبار مؤقتة).
# =====================================================================
set -euo pipefail
PSQL="psql -X -q -tA -U postgres -d ${PGDATABASE:-postgres}"
as_anon() { $PSQL -c "set role anon; select set_config('request.jwt.claims','{\"role\":\"anon\"}',false); $1" | tail -1; }

if $PSQL -c "select 1 from pg_namespace where nspname='auth'" | grep -q 1 && \
   ! $PSQL -c "select 1 from pg_roles where rolname='supabase_auth_admin'" | grep -q 1; then :; else
  echo "يبدو أن هذه ليست قاعدة الاختبار المحلية. توقف."; exit 1; fi

fail=0
# --- 1) الإصدار المتزامن
TOK=$(as_anon "select public.sl_start('teach','متزامنة تجريبية')->>'token';")
as_anon "select public.sl_submit_pre('$TOK','[2,1,0,0,1,2]'); select public.sl_acknowledge('$TOK'); select public.sl_submit_post('$TOK','[0,2,1,1,2,0]');" >/dev/null
for i in $(seq 1 20); do as_anon "select public.sl_issue_certificate('$TOK')->'certificate'->>'ref_no';" > /tmp/sl_cc_$i.out & done; wait
REFS=$(cat /tmp/sl_cc_*.out | sort -u | wc -l)
VALID=$($PSQL -c "select count(*) from public.certificates c join public.participations p on p.id=c.participation_id where p.display_name='متزامنة تجريبية' and c.status='valid'")
ALL=$($PSQL -c "select count(*) from public.certificates c join public.participations p on p.id=c.participation_id where p.display_name='متزامنة تجريبية'")
echo "1) 20 طلب إصدار متزامن: أرقام مرجعية مختلفة معادة = $REFS، سارية = $VALID، كل السجلات = $ALL"
[ "$REFS" = 1 ] && [ "$VALID" = 1 ] && [ "$ALL" = 1 ] || fail=1

# --- 2) اعتماد القبلي المتزامن بإجابات مختلفة
TOK2=$(as_anon "select public.sl_start('prin','متزامنة ثانية')->>'token';")
for i in $(seq 1 20); do
  a=$(( i % 3 )); as_anon "select public.sl_submit_pre('$TOK2','[$a,$a,$a,$a,$a,$a]')->>'status';" > /tmp/sl_cp_$i.out 2>/tmp/sl_cp_$i.err & done; wait
OK=$(cat /tmp/sl_cp_*.out | grep -c pre_submitted || true)
REJ=$(cat /tmp/sl_cp_*.err | grep -c 'SL:pre_already_submitted' || true)
STORED=$($PSQL -c "select pre_answers from public.participations where display_name='متزامنة ثانية'")
echo "2) 20 اعتماد قبلي متزامن: قُبل = $OK (منها إعادات بالإجابات نفسها)، رُفض = $REJ، المخزن = $STORED"
EXPECTED_SAME=$(for i in $(seq 1 20); do a=$(( i % 3 )); echo "{$a,$a,$a,$a,$a,$a}"; done | grep -c -x "$STORED")
[ "$OK" = "$EXPECTED_SAME" ] && [ $((OK + REJ)) = 20 ] || fail=1

# --- 3) الإقرار المتزامن
for i in $(seq 1 20); do as_anon "select public.sl_acknowledge('$TOK2')->>'ack_at';" > /tmp/sl_ca_$i.out & done; wait
ACKS=$(cat /tmp/sl_ca_*.out | sort -u | wc -l)
echo "3) 20 إقرار متزامن: أوقات إقرار مختلفة معادة = $ACKS"
[ "$ACKS" = 1 ] || fail=1

rm -f /tmp/sl_cc_*.out /tmp/sl_cp_*.out /tmp/sl_cp_*.err /tmp/sl_ca_*.out
if [ $fail = 0 ]; then echo "CONCURRENCY PASSED 3/3"; else echo "CONCURRENCY FAILED"; exit 1; fi
