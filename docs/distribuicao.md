# Distribuição — PWA, APK e Play Store

F5 do roadmap. Estado do código e o que falta de parte do dono do projeto.

## PWA (instalável em produção)

Já implementado no app React:

- Manifest + ícones da marca (`public/`, F0) e precache do service worker.
- **Update toast**: `registerType: 'prompt'` + componente
  `src/components/pwa/AtualizacaoPwa.tsx` — quando existe versão nova, o
  pastor vê "Atualizar" em vez de recarregar sem aviso.
- **Install prompt**: o mesmo componente captura `beforeinstallprompt` e
  mostra o banner "Instalar PastorHub" (dispensável, persistido em
  `localStorage`).

Verificação manual (Chrome desktop/Android):

1. `npm run dev` ou o site publicado.
2. DevTools → Application → Manifest sem erros; service worker registrado.
3. DevTools → Application → Service Workers → "Update on reload" off; publique
   um build novo e confirme o toast de atualização.
4. Barra de endereço → ícone de instalação; ou o banner do app.

## APK (Capacitor 8)

- `npm run apk:version` gera `android/version.properties` com
  **versionCode = nº de commits** e **versionName = `0.1.x-<sha>`** (o Gradle
  lê esse arquivo; sem ele, 1/1.0).
- `npm run apk:generate` = versionar + build web + `cap sync` + assembleRelease
  (release exige keystore — ver abaixo).
- **CI (`.github/workflows/apk.yml`)**:
  - job `debug`: roda em tags `v*` e em `workflow_dispatch`; publica o APK de
    debug como artefato.
  - job `release`: só em `workflow_dispatch` com `release=true`; restaura o
    keystore dos secrets e assina o release.

### Segredos do APK release (GitHub → Settings → Secrets)

| Secret | Conteúdo |
| --- | --- |
| `ANDROID_KEYSTORE_B64` | `base64` do `release-key.keystore` (`base64 -w0 arquivo.keystore`) |
| `ANDROID_KEYSTORE_PASSWORD` | senha da store |
| `ANDROID_KEY_ALIAS` | alias da chave |
| `ANDROID_KEY_PASSWORD` | senha da chave |

Gerar o keystore (uma vez, fora do repo):

```bash
keytool -genkeypair -v \
  -keystore release-key.keystore -alias pastorhub \
  -keyalg RSA -keysize 4096 -validity 10000
base64 -w0 release-key.keystore   # cola em ANDROID_KEYSTORE_B64
```

> O Gradle **não tem fallback de assinatura**: sem keystore, o build release
> falha de propósito (credencial comprometida = risco). Guardar backup do
> keystore em cofre — é ele que garante atualizações do app na Play Store.

## Play Store (checklist administrativo)

1. **Conta de desenvolvedor** (taxa única de US$ 25) + verificação de identidade.
2. **App**: `io.pastoral.app` · nome "PastorHub — Caderno do Pastor" · pt-BR.
3. **Ficha**: descrição curta/completa, capturas (celular/tablet ≥ 2 cada),
   ícone 512×512, banner 1024×500, categoria Estilo de vida.
4. **Política de privacidade**: URL pública (usar a página do site) —
   obrigatória por ser app de dados sensíveis (religioso).
5. **Segurança dos dados**: declarar coleta (e-mail, conteúdo gerado, áudio
   processado no Meet AI), criptografia em trânsito, exclusão de conta.
6. **Classificação de conteúdo**: questionário IARC (sem violência/sexo).
7. **Trilha de teste**: `testing` interna → fechada (20–50 pastores) → aberta →
   produção. Subir o APK assinado do job `release`.
8. **Anúncio de app**: declarar; direcionamento de conteúdo para adultos não.
9. **Deep links WhatsApp → app**: configurar App Links (`assetlinks.json`) na
   parte de cima quando o app tiver domínio próprio; por ora, os lembretes do
   WhatsApp abrem o PWA.
10. **Onboarding de 1ª execução**: primeiro acesso guia para criar o 1º
    sermão/atendimento (implementar no app React antes do beta).

## Roteiro de lançamento (resumo)

```bash
# 1. Keystore + secrets (tabela acima)
# 2. Disparar o job release:
gh workflow run apk.yml --ref main -f release=true
# 3. Baixar o artefato pastorhub-release-apk e subir na trilha de teste interna
```
