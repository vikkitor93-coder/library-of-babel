#!/usr/bin/env python3
"""check.py's rule for a timing entry that failed, with made-up numbers. Run: tools/test-medians.py"""
import importlib.util, pathlib, sys
HERE = pathlib.Path(__file__).resolve().parent; sys.dont_write_bytecode = True
spec = importlib.util.spec_from_file_location('check', HERE / 'check.py'); c = importlib.util.module_from_spec(spec); spec.loader.exec_module(c)
bad = 0
def ok(name, x, info=''):
    global bad; print(('PASS ' if x else 'FAIL ') + name + ('' if x else '  ' + str(info))); bad += not x

t = c.checks_of('PASS tab: playing on never stands still  longest stop 120 ms\nFAIL pc: back to the lobby (900 ms) never stands still  longest stop 620 ms\n'
                'FAIL slow phone, tapped at once: in the lobby within about 2 s  2708 {"worst":131}\nPASS phone, slow chip: no stop  {"worst":273,"n":5}\nPASS no errors')
ok('the times are read', [v for _, v in t.values()] == [120, 620, 2708, 273, None], t)
ok('the tap time is not part of a name', 'pc: back to the lobby never stands still' in t, t)

def runs(values, limit=600, name='x: going in never stands still'): return [{name: (v < limit, v)} for v in values]
def j(new, old, limit=600, name='x: going in never stands still'): return c.judge(name, runs(new, limit, name), runs(old, limit, name))
ok('within the limit by the median, one bad run', j([300, 900, 310], [200, 200, 200])[0])
ok('over the limit, the released page fine: fails', not j([900, 920, 910], [300, 310, 300])[0])
r = j([2708, 2700, 2800], [2550, 2500, 2600], 2000); ok('both over, 6 % worse: passes, numbers told', r[0] and 'both over the limit: new 2708, released 2550' in r[1], r)
ok('both over, 30 % worse: fails', not j([3300, 3300, 3300], [2500, 2500, 2500], 2000)[0])
p = 'x: playing on never stands still'
ok('a stop while playing: never more than 50 ms worse', not j([1060, 1060, 1060], [1000, 1000, 1000], name=p)[0] and j([1040, 1040, 1040], [1000, 1000, 1000], name=p)[0])
ok('a check without a time: alike passes, only new failing fails', c.judge('e', [{'e': (False, None)}] * 3, [{'e': (False, None)}] * 3)[0] and not c.judge('e', [{'e': (False, None)}] * 3, [{'e': (True, None)}] * 3)[0])
ok('a check the new page did not get to fails', not c.judge('e', [{}] * 3, [{'e': (True, 1)}] * 3)[0])

ok('a number where more is better is not compared', not c.judge('x: the ordinary ones were slow here', [{'x: the ordinary ones were slow here': (False, 600)}] * 3, [{'x: the ordinary ones were slow here': (True, 900)}] * 3)[0])

order = []
def page(who, vals):
    it = iter(vals)
    def run(names):
        order.append(who); v = next(it); return '%s x: going in  longest stop %d ms' % ('PASS' if v < 600 else 'FAIL', v)
    return run
good, lines = c.medians(['x: going in'], page('new', [700, 500, 500]), page('old', [500, 500, 500]))
ok('new and released in turn, three of each', good and order == ['new', 'old'] * 3, order)
order.clear(); good, lines = c.medians(['x: going in'], page('new', [900] * 5), page('old', [500] * 5))
ok('five of each when still worse', not good and order == ['new', 'old'] * 5 and lines[0].startswith('WORSE'), (order, lines))
ok('the test is told the sizes and parts', c.narrowed('freeze', 'node f $HTML', ['tab: playing on']) == 'node f $HTML tab' and c.narrowed('lobby-freeze', 'node l $HTML', ['slow phone, x', 'tab, slow chip: y']) == 'ONLY=cpu,chip node l $HTML')
print('%d FAILED' % bad if bad else 'all passed'); sys.exit(1 if bad else 0)
