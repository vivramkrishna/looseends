// Phase 0 spike console (throwaway; replaced by the real console in Phase 2).
import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  BarChart, Box, Button, ButtonGroup, CodeBlock, DynamicTable, FilePicker, Heading, Inline, Lozenge,
  SectionMessage, Stack, Tab, TabList, TabPanel, Tabs, Text, Textfield, UserPicker,
} from '@forge/react';
import { invoke as bridgeInvoke } from '@forge/bridge';

const invoke = async <T = unknown,>(key: string, payload?: Record<string, unknown>) => (await bridgeInvoke(key, payload)) as T;

type Principal = 'user' | 'app';
interface ProbeInfo { id: string; spike: string; title: string; product: string; principals: Principal[]; params: string[] }
interface Result { probe: string; spike: string; principal: Principal; status: number; ms: number; body: string; note?: string }

const PARAMS = ['who', 'to', 'to2', 'op', 'filterId', 'dashboardId', 'itemId', 'boardId', 'projectKey', 'componentId', 'roleId', 'issueKey', 'verdict', 'pageId', 'pageAri', 'spaceId', 'spaceKey', 'queryKey', 'typeName'];

const tone = (s: number) => (s >= 200 && s < 300 ? 'success' : s === 0 ? 'default' : s >= 400 || s < 0 ? 'removed' : 'moved');

function App() {
  const [probes, setProbes] = useState<{ read: ProbeInfo[]; write: ProbeInfo[] }>();
  const [error, setError] = useState<string>();
  const [params, setParams] = useState<Record<string, string>>({});
  const [results, setResults] = useState<Result[]>([]);
  const [busy, setBusy] = useState<string>();
  const [selected, setSelected] = useState<Result>();
  const [misc, setMisc] = useState<unknown>();

  useEffect(() => {
    invoke<{ read: ProbeInfo[]; write: ProbeInfo[]; error?: string }>('spike.list')
      .then((r) => (r.error ? setError(r.error) : setProbes({ read: r.read, write: r.write })))
      .catch((e) => setError(String(e)));
  }, []);

  const run = async (p: ProbeInfo, principal: Principal, confirm = false) => {
    setBusy(`${p.id}/${principal}`);
    try {
      const r = await invoke<Result & { error?: string }>('spike.run', { id: p.id, principal, params, confirm });
      if (r.error) setError(r.error);
      else { setResults((rs) => [r, ...rs]); setSelected(r); }
    } catch (e) { setError(String(e)); }
    setBusy(undefined);
  };

  const runAllReads = async () => {
    for (const p of probes?.read ?? []) for (const pr of p.principals) await run(p, pr);
  };

  const stepLoop = async () => {
    setBusy('loop');
    const times: number[] = [];
    let failures = 0;
    for (let i = 0; i < 50; i++) {
      const t0 = Date.now();
      try { await invoke('spike.sleep', { ms: 200 }); } catch { failures++; }
      times.push(Date.now() - t0);
    }
    setMisc({ spike: 'S8 loop x50 (200 ms each)', failures, min: Math.min(...times), max: Math.max(...times), avg: Math.round(times.reduce((a, b) => a + b, 0) / times.length) });
    setBusy(undefined);
  };

  const longCall = async (ms: number) => {
    setBusy(`sleep${ms}`);
    const t0 = Date.now();
    try { setMisc({ spike: `S8 single call ${ms} ms`, result: await invoke('spike.sleep', { ms }), wall: Date.now() - t0 }); }
    catch (e) { setMisc({ spike: `S8 single call ${ms} ms`, error: String(e), wall: Date.now() - t0 }); }
    setBusy(undefined);
  };

  const probeRows = (list: ProbeInfo[], write: boolean) => list.map((p) => ({
    key: p.id,
    cells: [
      { key: 's', content: p.spike },
      { key: 't', content: <Text>{p.title}</Text> },
      { key: 'p', content: <Text>{p.params.join(', ') || '—'}</Text> },
      { key: 'r', content: (
        <ButtonGroup>
          {p.principals.map((pr) => (
            <Button key={pr} appearance={write ? 'warning' : 'default'} isDisabled={!!busy} onClick={() => run(p, pr, write)}>{pr}</Button>
          ))}
        </ButtonGroup>
      ) },
    ],
  }));

  const head = { cells: [{ key: 's', content: 'Spike' }, { key: 't', content: 'Probe' }, { key: 'p', content: 'Params' }, { key: 'r', content: 'Run as' }] };

  return (
    <Stack space="space.200">
      <Heading size="large">Loose Ends: Phase 0 spikes</Heading>
      <SectionMessage appearance="warning">
        <Text>Throwaway test page. Write probes really change owners on this site: use test objects only. Personal fields (email, avatars) are removed from results.</Text>
      </SectionMessage>
      {error && <SectionMessage appearance="error"><Text>{error}</Text></SectionMessage>}
      <Box>
        <Text>Parameters (leave "who" empty to use yourself):</Text>
        <Inline space="space.100" shouldWrap>
          {PARAMS.map((k) => (
            <Box key={k} xcss={{ width: '180px' }}>
              <Textfield placeholder={k} onChange={(e) => { const v = e.target.value; setParams((ps) => ({ ...ps, [k]: v })); }} />
            </Box>
          ))}
        </Inline>
      </Box>
      <Tabs id="spikes">
        <TabList>
          <Tab>Read probes</Tab>
          <Tab>Write probes</Tab>
          <Tab>SQL / timing</Tab>
          <Tab>UI Kit</Tab>
        </TabList>
        <TabPanel>
          <Stack space="space.100">
            <Button appearance="primary" isDisabled={!!busy || !probes} onClick={runAllReads}>Run all read probes</Button>
            <DynamicTable head={head} rows={probeRows(probes?.read ?? [], false)} />
          </Stack>
        </TabPanel>
        <TabPanel>
          <DynamicTable head={head} rows={probeRows(probes?.write ?? [], true)} />
        </TabPanel>
        <TabPanel>
          <ButtonGroup>
            <Button isDisabled={!!busy} onClick={async () => { setBusy('sql'); setMisc(await invoke('spike.sql')); setBusy(undefined); }}>SQL probe</Button>
            <Button isDisabled={!!busy} onClick={stepLoop}>Step loop x50</Button>
            <Button isDisabled={!!busy} onClick={() => longCall(20_000)}>Call 20 s</Button>
            <Button isDisabled={!!busy} onClick={() => longCall(27_000)}>Call 27 s</Button>
          </ButtonGroup>
        </TabPanel>
        <TabPanel>
          <Stack space="space.200">
            <UserPicker label="UserPicker" name="u" onChange={(u) => setMisc({ spike: 'S14 UserPicker', value: u })} />
            <BarChart data={[['J1', 4], ['J3', 2], ['C1', 6]]} xAccessor={0} yAccessor={1} title="BarChart" />
            <FilePicker label="FilePicker (try the automation export)" onChange={(files) => setMisc({ spike: 'S14 FilePicker', files: files.map((f) => ({ name: f.name, size: f.size, type: f.type, base64Chars: f.data.length })) })} />
          </Stack>
        </TabPanel>
      </Tabs>
      {busy && <Text>Running {busy}…</Text>}
      {misc !== undefined && <CodeBlock language="json" text={JSON.stringify(misc, null, 2)} />}
      {results.length > 0 && (
        <Stack space="space.100">
          <Heading size="small">Results (newest first; also in forge logs as SPIKE lines)</Heading>
          <DynamicTable
            head={{ cells: [{ key: 'p', content: 'Probe' }, { key: 'a', content: 'As' }, { key: 's', content: 'Status' }, { key: 'm', content: 'ms' }, { key: 'v', content: '' }] }}
            rows={results.map((r, i) => ({
              key: `${i}`,
              cells: [
                { key: 'p', content: `${r.spike} ${r.probe}` },
                { key: 'a', content: r.principal },
                { key: 's', content: <Lozenge appearance={tone(r.status)}>{String(r.status)}</Lozenge> },
                { key: 'm', content: String(r.ms) },
                { key: 'v', content: <Button appearance="subtle" onClick={() => setSelected(r)}>View</Button> },
              ],
            }))}
          />
          {selected && <CodeBlock language="json" text={`// ${selected.spike} ${selected.probe} as ${selected.principal}: ${selected.status}${selected.note ? ` (${selected.note})` : ''}\n${selected.body}`} />}
          <CodeBlock language="json" text={JSON.stringify(results.map(({ body: _b, ...r }) => r))} />
        </Stack>
      )}
    </Stack>
  );
}

ForgeReconciler.render(<React.StrictMode><App /></React.StrictMode>);
