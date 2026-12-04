/// <reference types="vitest" />

// Importa defineConfig do Vitest (reexporta o do Vite) para configurar test.exclude
import { defineConfig, defaultExclude } from 'vitest/config';
// Plugin para React com SWC (mais rápido que Babel)
import react from '@vitejs/plugin-react-swc';
// Plugin oficial do Tailwind CSS para Vite 4.0+
import tailwindcss from '@tailwindcss/vite';
// Plugin para PWA (Progressive Web App)
import { VitePWA } from 'vite-plugin-pwa';
// Utilitário para resolução de caminhos
import path from 'path';

// Exporta a configuração padrão do Vite
export default defineConfig({
  // Lista de plugins ativos
  plugins: [
    react(), // Habilita React/JSX
    tailwindcss(), // Habilita processamento do Tailwind
    // Configuração do PWA para funcionalidade offline e instalação
    VitePWA({
      // 'prompt' + hook React: o app mostra o toast "Nova versão disponível"
      // em vez de recarregar a página sem avisar o pastor.
      registerType: 'prompt',
      injectRegister: null, // o registro é feito pelo componente AtualizacaoPwa
      includeAssets: ['favicon.ico', 'apple-touch-icon.png', 'mask-icon.svg'], // Assets estáticos a incluir no cache
      manifest: {
        name: 'PastorHub - Caderno do Pastor', // Nome completo do app
        short_name: 'PastorHub', // Nome curto para tela inicial
        description: 'App para gestão pastoral e sermões com IA', // Descrição
        lang: 'pt-BR', // Idioma do app
        theme_color: '#ffffff', // Cor do tema (barra de status)
        icons: [
          // Ícones para diferentes tamanhos de tela
          {
            src: 'pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
          },
          {
            src: 'pwa-512x512-maskable.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
    }),
  ],
  test: {
    setupFiles: ['./src/test/setup.ts'],
    // Evita coletar testes de worktrees do Claude (.claude/) além dos excludes padrão
    exclude: [...defaultExclude, '**/.claude/**'],
  },
  // Configuração de resolução de módulos e aliases
  resolve: {
    extensions: ['.js', '.jsx', '.ts', '.tsx', '.json'], // Extensões suportadas
    alias: {
      // Aliases para pacotes específicos para garantir versão correta
      'vaul@1.1.2': 'vaul',
      'sonner@2.0.3': 'sonner',
      'recharts@2.15.2': 'recharts',
      'react-resizable-panels@2.1.7': 'react-resizable-panels',
      'react-hook-form@7.55.0': 'react-hook-form',
      'react-day-picker@8.10.1': 'react-day-picker',
      'next-themes@0.4.6': 'next-themes',
      'lucide-react@0.487.0': 'lucide-react',
      'input-otp@1.4.2': 'input-otp',
      'embla-carousel-react@8.6.0': 'embla-carousel-react',
      'cmdk@1.1.1': 'cmdk',
      'class-variance-authority@0.7.1': 'class-variance-authority',
      // Aliases para componentes Radix UI para evitar duplicidade de versões
      '@radix-ui/react-tooltip@1.1.8': '@radix-ui/react-tooltip',
      '@radix-ui/react-toggle@1.1.2': '@radix-ui/react-toggle',
      '@radix-ui/react-toggle-group@1.1.2': '@radix-ui/react-toggle-group',
      '@radix-ui/react-tabs@1.1.3': '@radix-ui/react-tabs',
      '@radix-ui/react-switch@1.1.3': '@radix-ui/react-switch',
      '@radix-ui/react-slot@1.1.2': '@radix-ui/react-slot',
      '@radix-ui/react-slider@1.2.3': '@radix-ui/react-slider',
      '@radix-ui/react-separator@1.1.2': '@radix-ui/react-separator',
      '@radix-ui/react-select@2.1.6': '@radix-ui/react-select',
      '@radix-ui/react-scroll-area@1.2.3': '@radix-ui/react-scroll-area',
      '@radix-ui/react-radio-group@1.2.3': '@radix-ui/react-radio-group',
      '@radix-ui/react-progress@1.1.2': '@radix-ui/react-progress',
      '@radix-ui/react-popover@1.1.6': '@radix-ui/react-popover',
      '@radix-ui/react-navigation-menu@1.2.5':
        '@radix-ui/react-navigation-menu',
      '@radix-ui/react-menubar@1.1.6': '@radix-ui/react-menubar',
      '@radix-ui/react-label@2.1.2': '@radix-ui/react-label',
      '@radix-ui/react-hover-card@1.1.6': '@radix-ui/react-hover-card',
      '@radix-ui/react-dropdown-menu@2.1.6': '@radix-ui/react-dropdown-menu',
      '@radix-ui/react-dialog@1.1.6': '@radix-ui/react-dialog',
      '@radix-ui/react-context-menu@2.2.6': '@radix-ui/react-context-menu',
      '@radix-ui/react-collapsible@1.1.3': '@radix-ui/react-collapsible',
      '@radix-ui/react-checkbox@1.1.4': '@radix-ui/react-checkbox',
      '@radix-ui/react-avatar@1.1.3': '@radix-ui/react-avatar',
      '@radix-ui/react-aspect-ratio@1.1.2': '@radix-ui/react-aspect-ratio',
      '@radix-ui/react-alert-dialog@1.1.6': '@radix-ui/react-alert-dialog',
      '@radix-ui/react-accordion@1.2.3': '@radix-ui/react-accordion',
      // Alias '@' para a pasta src
      '@': path.resolve(__dirname, './src'),
    },
  },
});
