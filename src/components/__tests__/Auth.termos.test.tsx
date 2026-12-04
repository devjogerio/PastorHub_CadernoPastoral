/* @vitest-environment jsdom */
/* ============================================================
   LGPD: o cadastro exige o aceite dos Termos e da Política.
   Sem aceite, nenhuma chamada de SignUp é feita.
   ============================================================ */
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const estado = vi.hoisted(() => ({ signUps: [] as Array<Record<string, unknown>> }));

vi.mock("../../lib/supabaseService", () => ({
  SupabaseService: {
    signUp: vi.fn(async (_email: string, _senha: string, dados: Record<string, unknown>) => {
      estado.signUps.push(dados);
      return { user: { id: "u1" } };
    }),
    signIn: vi.fn(),
    signInWithGoogle: vi.fn(),
  },
}));

import { Auth, URL_PRIVACIDADE, URL_TERMOS } from "../Auth";

let container: HTMLElement;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  estado.signUps.length = 0;
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function abrirCadastro() {
  const aba = Array.from(container.querySelectorAll('[role="tab"]'))
    .find((item) => item.textContent === 'Cadastrar') as HTMLButtonElement;
  act(() => {
    aba.focus();
    aba.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
    );
    aba.click();
  });
}

function preencher(id: string, valor: string) {
  const campo = container.querySelector(`#${id}`) as HTMLInputElement;
  // React substitui o setter de value; usamos o nativo para o onChange disparar.
  const setter = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    'value',
  )?.set;
  act(() => {
    setter?.call(campo, valor);
    campo.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

async function submeter() {
  // O formulário de cadastro é identificado pelos campos signup-* (o de login
  // também está montado pelo Radix Tabs).
  const formulario = container.querySelector('#signup-password')?.closest('form') as HTMLFormElement;
  act(() => {
    formulario.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
  // handleSignup é async: drena as microtarefas antes de afirmar.
  await act(async () => {});
}

describe('Auth — consentimento LGPD no cadastro', () => {
  it('exibe os links de termos e privacidade', () => {
    act(() => root.render(<Auth />));
    abrirCadastro();

    const links = Array.from(container.querySelectorAll('a')).map((a) => a.href);
    expect(links).toContain(URL_TERMOS);
    expect(links).toContain(URL_PRIVACIDADE);
  });

  it('bloqueia o cadastro sem o aceite e não chama signUp', async () => {
    act(() => root.render(<Auth />));
    abrirCadastro();
    preencher('signup-name', 'Pr. João');
    preencher('signup-email', 'joao@igreja.com');
    preencher('signup-password', 'senha1234');
    await submeter();

    const alerta = Array.from(container.querySelectorAll('[role="alert"]'))
      .map((item) => item.textContent || '').join(' ');
    expect(alerta).toContain('Aceite os Termos');
    expect(estado.signUps).toHaveLength(0);
  });

  it('registra o aceite nos metadados quando marcado', async () => {
    act(() => root.render(<Auth />));
    abrirCadastro();
    preencher('signup-name', 'Pr. João');
    preencher('signup-email', 'joao@igreja.com');
    preencher('signup-password', 'senha1234');

    const caixa = container.querySelector('#aceitou-termos') as HTMLInputElement;
    act(() => caixa.click());
    await submeter();

    expect(estado.signUps).toHaveLength(1);
    expect(estado.signUps[0]).toMatchObject({
      full_name: 'Pr. João',
      aceitou_termos: true,
    });
    expect(String(estado.signUps[0].aceitou_termos_em)).toBeTruthy();
  });
});
