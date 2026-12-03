import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeAll, expect, it, vi } from 'vitest'
import App from '../App'
import { demo, incident } from '../test/fixtures'

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '')
  }
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open')
  }
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})
function Location() {
  return <output data-testid="url">{useLocation().search}</output>
}
function mount(url: string) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter useTransitions={false} initialEntries={[url]}>
        <App />
        <Location />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return client
}
function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

it('opens a service-filtered explorer, switches layouts and clears a search with no matches', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => json(demo())),
  )
  mount('/')
  fireEvent.click(await screen.findByRole('link', { name: /Search index, Watching/ }))
  expect(await screen.findByRole('link', { name: 'Search queue delay' })).toBeTruthy()
  expect(screen.queryByRole('link', { name: 'Checkout authorization timeouts' })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Board' }))
  expect(screen.getByRole('heading', { name: /Triage/ })).toBeTruthy()
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'no-match' } })
  expect(await screen.findByRole('heading', { name: 'No matching incidents' })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Clear all filters' }))
  expect(await screen.findByRole('link', { name: 'Checkout authorization timeouts' })).toBeTruthy()
  expect(screen.getByTestId('url').textContent).toBe('?view=board')
})

it('exposes daily chart values to keyboard users and changes the date range', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => json(demo())),
  )
  mount('/')
  const group = await screen.findByRole('group', { name: /Daily volumes/ })
  expect(within(group).getAllByRole('button')).toHaveLength(7)
  fireEvent.change(screen.getByLabelText('Chart time range'), { target: { value: '14' } })
  const buttons = within(group).getAllByRole('button')
  expect(buttons).toHaveLength(14)
  fireEvent.keyDown(buttons[13], { key: 'Home' })
  expect(document.activeElement).toBe(buttons[0])
  expect(buttons[0].getAttribute('aria-pressed')).toBe('true')
})

it('restores the cached incident on a failed save and preserves the response draft', async () => {
  let release!: (response: Response) => void
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_url: string, init: RequestInit) =>
      init.method === 'PATCH'
        ? new Promise<Response>((resolve) => {
            release = resolve
          })
        : json(demo()),
    ),
  )
  const client = mount('/incidents?incident=1048')
  const panel = within(await screen.findByRole('dialog'))
  fireEvent.change(panel.getByLabelText('Status'), { target: { value: 'Resolved' } })
  const note = panel.getByLabelText(/Response note/) as HTMLTextAreaElement
  fireEvent.change(note, { target: { value: 'Keep this handoff.' } })
  fireEvent.click(panel.getByRole('button', { name: 'Save update' }))
  const cached = () =>
    client
      .getQueryData<ReturnType<typeof demo>>(['workspace'])
      ?.incidents.find((item) => item.id === 1048)?.status
  await waitFor(() => expect(cached()).toBe('Resolved'))
  release(json({ detail: 'Unavailable' }, 503))
  await panel.findByRole('alert')
  expect(cached()).toBe('Investigating')
  expect(note.value).toBe('Keep this handoff.')
})

it('creates a new incident and opens its detail from the returned API record', async () => {
  const fetcher = vi.fn(async (url: string, init: RequestInit) => {
    if (url.endsWith('/workspace')) return json(demo())
    const body = JSON.parse(String(init.body))
    expect(body.request_id).toMatch(/^[a-f0-9-]{36}$/)
    return json(incident({ ...body, id: 1049, status: 'Triage' }), 201)
  })
  vi.stubGlobal('fetch', fetcher)
  mount('/')
  fireEvent.click(await screen.findByRole('link', { name: 'New incident' }))
  const form = within(await screen.findByRole('dialog'))
  fireEvent.change(form.getByLabelText('Incident title'), { target: { value: 'Slow receipt job' } })
  fireEvent.click(form.getByRole('button', { name: 'Create incident' }))
  expect(await screen.findByRole('dialog', { name: 'Slow receipt job' })).toBeTruthy()
  expect(screen.getByTestId('url').textContent).toBe('?incident=1049')
})
