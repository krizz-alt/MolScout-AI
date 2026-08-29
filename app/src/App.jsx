import { useEffect, useRef, useState, useCallback } from 'react'
import * as $3Dmol from '3dmol'
import './App.css'

const PRESETS = [
  { id: '1HSG', name: 'HIV-1 Protease', drug: 'Indinavir', tag: 'Antiviral' },
  { id: '6LU7', name: 'SARS-CoV-2 Mpro', drug: 'N3 inhibitor', tag: 'Antiviral' },
  { id: '3ERT', name: 'Estrogen Receptor', drug: 'Tamoxifen', tag: 'Oncology' },
  { id: '4EY7', name: 'Acetylcholinesterase', drug: 'Donepezil', tag: 'Neurology' },
  { id: '2HYY', name: 'ABL Kinase', drug: 'Imatinib', tag: 'Oncology' },
  { id: '1M17', name: 'EGFR Kinase', drug: 'Erlotinib', tag: 'Oncology' },
]

const STYLES = ['cartoon', 'stick', 'sphere', 'line']
const SCHEMES = [
  { id: 'spectrum', label: 'Spectrum' },
  { id: 'chain', label: 'By Chain' },
  { id: 'ssPyMol', label: 'Secondary Structure' },
  { id: 'element', label: 'Element' },
]

export default function App() {
  const containerRef = useRef(null)
  const viewerRef = useRef(null)
  const [pdbId, setPdbId] = useState('1HSG')
  const [query, setQuery] = useState('')
  const [style, setStyle] = useState('cartoon')
  const [scheme, setScheme] = useState('spectrum')
  const [surface, setSurface] = useState(false)
  const [showLigand, setShowLigand] = useState(true)
  const [spin, setSpin] = useState(true)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [meta, setMeta] = useState(null)
  const [ligands, setLigands] = useState([])

  const applyStyles = useCallback(() => {
    const viewer = viewerRef.current
    if (!viewer) return
    viewer.setStyle({}, {})
    viewer.removeAllSurfaces()

    const colorSpec = {}
    if (scheme === 'spectrum') colorSpec.color = 'spectrum'
    else if (scheme === 'chain') colorSpec.colorscheme = 'chain'
    else if (scheme === 'ssPyMol') colorSpec.colorscheme = 'ssPyMol'
    else colorSpec.colorscheme = 'default'

    const proteinSel = { hetflag: false }
    if (style === 'cartoon') viewer.setStyle(proteinSel, { cartoon: { ...colorSpec, arrows: true } })
    else if (style === 'stick') viewer.setStyle(proteinSel, { stick: { radius: 0.15, ...colorSpec } })
    else if (style === 'sphere') viewer.setStyle(proteinSel, { sphere: { scale: 0.35, ...colorSpec } })
    else viewer.setStyle(proteinSel, { line: colorSpec })

    if (showLigand) {
      viewer.setStyle({ hetflag: true, not: { resn: 'HOH' } }, {
        stick: { radius: 0.28, colorscheme: 'magentaCarbon' },
        sphere: { scale: 0.28, colorscheme: 'magentaCarbon' },
      })
    }
    if (surface) {
      viewer.addSurface($3Dmol.SurfaceType.VDW, { opacity: 0.55, color: '#1b3a4b' }, { hetflag: false })
    }
    viewer.render()
  }, [style, scheme, surface, showLigand])

  const loadStructure = useCallback(async (id) => {
    const viewer = viewerRef.current
    if (!viewer) return
    setLoading(true)
    setError(null)
    setMeta(null)
    setLigands([])
    try {
      const res = await fetch(`https://files.rcsb.org/download/${id}.pdb`)
      if (!res.ok) throw new Error(`Structure "${id}" not found in RCSB PDB`)
      const pdb = await res.text()
      viewer.removeAllModels()
      viewer.removeAllSurfaces()
      viewer.addModel(pdb, 'pdb')

      const atoms = viewer.getModel().selectedAtoms({})
      const chains = [...new Set(atoms.filter(a => !a.hetflag).map(a => a.chain))]
      const hets = [...new Set(atoms.filter(a => a.hetflag && a.resn !== 'HOH').map(a => a.resn))]
      const title = (pdb.match(/^TITLE\s+\d?\s*(.+)$/gm) || [])
        .map(l => l.replace(/^TITLE\s+\d?\s*/, '').trim()).join(' ')
      setMeta({ id, title, chains, atomCount: atoms.length })
      setLigands(hets)
      setPdbId(id)
      applyStyles()
      viewer.zoomTo()
      viewer.render()
      viewer.spin(spin ? 'y' : false)
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }, [applyStyles, spin])

  useEffect(() => {
    const viewer = $3Dmol.createViewer(containerRef.current, {
      backgroundColor: '#060b14',
      antialias: true,
    })
    viewerRef.current = viewer
    loadStructure('1HSG')
    const onResize = () => viewer.resize()
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => { applyStyles() }, [applyStyles])
  useEffect(() => { viewerRef.current?.spin(spin ? 'y' : false) }, [spin])

  const focusLigand = (resn) => {
    const viewer = viewerRef.current
    if (!viewer) return
    viewer.zoomTo({ resn })
    viewer.render()
  }

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">
            <span className="hex" />
          </div>
          <div>
            <h1>MolScout<span className="accent">AI</span></h1>
            <p className="tagline">Structure Intelligence Console</p>
          </div>
        </div>

        <form
          className="search"
          onSubmit={(e) => { e.preventDefault(); if (query.trim()) loadStructure(query.trim().toUpperCase()) }}
        >
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="PDB ID  e.g. 6VXX"
            maxLength={4}
            spellCheck={false}
          />
          <button type="submit" disabled={loading}>{loading ? '…' : 'Load'}</button>
        </form>
        {error && <div className="error">{error}</div>}

        <section>
          <h2>Drug–Target Library</h2>
          <ul className="presets">
            {PRESETS.map((p) => (
              <li key={p.id}>
                <button
                  className={pdbId === p.id ? 'preset active' : 'preset'}
                  onClick={() => loadStructure(p.id)}
                >
                  <span className="preset-id">{p.id}</span>
                  <span className="preset-name">{p.name}</span>
                  <span className="preset-drug">⌬ {p.drug}</span>
                  <span className={`chip chip-${p.tag.toLowerCase()}`}>{p.tag}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>

        <section>
          <h2>Representation</h2>
          <div className="seg">
            {STYLES.map((s) => (
              <button key={s} className={style === s ? 'on' : ''} onClick={() => setStyle(s)}>{s}</button>
            ))}
          </div>
          <h2>Color Scheme</h2>
          <div className="seg wrap">
            {SCHEMES.map((s) => (
              <button key={s.id} className={scheme === s.id ? 'on' : ''} onClick={() => setScheme(s.id)}>{s.label}</button>
            ))}
          </div>
          <div className="toggles">
            <label><input type="checkbox" checked={surface} onChange={(e) => setSurface(e.target.checked)} /> Molecular surface</label>
            <label><input type="checkbox" checked={showLigand} onChange={(e) => setShowLigand(e.target.checked)} /> Highlight bound drug</label>
            <label><input type="checkbox" checked={spin} onChange={(e) => setSpin(e.target.checked)} /> Auto-rotate</label>
          </div>
        </section>
      </aside>

      <main className="stage">
        <div className="viewport" ref={containerRef} />
        {loading && <div className="overlay"><div className="pulse" />Fetching structure…</div>}

        <header className="hud hud-top">
          <span className="hud-id">{pdbId}</span>
          {meta?.title && <span className="hud-title">{meta.title}</span>}
        </header>

        <footer className="hud hud-bottom">
          {meta && (
            <div className="stats">
              <span><b>{meta.atomCount.toLocaleString()}</b> atoms</span>
              <span><b>{meta.chains.length}</b> chain{meta.chains.length !== 1 ? 's' : ''} ({meta.chains.join(', ')})</span>
              <span><b>{ligands.length}</b> hetero groups</span>
            </div>
          )}
          {ligands.length > 0 && (
            <div className="ligand-row">
              <span className="lig-label">Bound compounds:</span>
              {ligands.map((l) => (
                <button key={l} className="lig" onClick={() => focusLigand(l)} title={`Zoom to ${l}`}>{l}</button>
              ))}
            </div>
          )}
        </footer>
      </main>
    </div>
  )
}
