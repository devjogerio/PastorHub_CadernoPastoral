import { useState } from "react";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Textarea } from "./ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select";
import { SheetHeader, SheetTitle, SheetDescription, SheetFooter } from "./ui/sheet";
import { Sparkles, Loader2, BookOpen , AlertTriangle} from "lucide-react";
import { toast } from "sonner@2.0.3";
import type { Sermon } from "../types";
import { isSupabaseConfigured } from "../lib/supabase";
import { SupabaseService } from "../lib/supabaseService";

interface SermonGeneratorProps {
  onSermonCreated: (sermon: Sermon) => void;
  onCancel: () => void;
}

export function SermonGenerator({ onSermonCreated, onCancel }: SermonGeneratorProps) {
  const [loading, setLoading] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [formData, setFormData] = useState({
    titulo: "",
    texto_biblico: "",
    tema: "",
    publico_alvo: "",
    tipo_sermao: "",
    tom: "",
    observacoes: "",
  });

  const handleInputChange = (field: string, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const generateSermonWithAI = async () => {
    // Validação
    if (!formData.texto_biblico || !formData.tema || !formData.publico_alvo || !formData.tipo_sermao) {
      toast.error("Preencha todos os campos obrigatórios");
      return;
    }

    setLoading(true);
    setErro(null);

    try {
      if (!isSupabaseConfigured()) throw new Error("SUPABASE_OFF");

      // Geração real via Edge Function generate-sermon (fair-use por plano)
      const gerado = await SupabaseService.generateSermonWithAI({
        titulo: formData.titulo || undefined,
        texto_biblico: formData.texto_biblico,
        tema: formData.tema,
        publico_alvo: formData.publico_alvo,
        tipo_sermao: formData.tipo_sermao,
        tom: formData.tom || undefined,
        observacoes: formData.observacoes || undefined,
      });

      onSermonCreated({ ...gerado, gerado_ia: true });
      toast.success("Sermão gerado — revise antes de pregar.");
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      const indisponivel = msg === "SUPABASE_OFF" || /404|not found|não configurado/i.test(msg);

      if (indisponivel) {
        // Fallback extrativo (sem LLM): esboço local com o que foi pedido
        const html = esbocoExtrativo(formData);
        onSermonCreated({
          id: Date.now().toString(),
          titulo: formData.titulo || extractTitleFromResponse(html),
          texto_biblico: formData.texto_biblico,
          tema: formData.tema,
          publico_alvo: formData.publico_alvo,
          tipo_sermao: formData.tipo_sermao,
          conteudo_html: html,
          conteudo_plain: stripHtml(html),
          tags: generateTags(formData.tema, formData.texto_biblico),
          data_criacao: new Date().toISOString().split("T")[0],
          data_pregado: null,
          status_pregado: false,
          local_pregado: "",
          gerado_ia: false,
        });
        toast.info("IA indisponível — esboço montado em modo extrativo local.");
      } else {
        console.error("Erro ao gerar sermão:", error);
        setErro(msg || "Erro ao gerar sermão.");
        toast.error("Erro ao gerar sermão. Tente novamente.");
      }
    } finally {
      setLoading(false);
    }
  };

  /* Esboço extrativo local (sem LLM) usado quando a Edge Function está fora do ar */
  const esbocoExtrativo = (d: typeof formData): string => {
    const tom = (d.tom || "pastoral").toLowerCase();
    return `<h2>${d.titulo || escapeAttr(d.tema)}</h2>
<p><strong>Texto bíblico:</strong> ${escapeAttr(d.texto_biblico)}</p>
<h3>Introdução</h3>
<p>Este esboço foi montado em <em>modo extrativo</em> (sem inteligência artificial), partindo de ${escapeAttr(d.texto_biblico)} com o tema <strong>${escapeAttr(d.tema)}</strong>, para ${escapeAttr(d.publico_alvo)}, em tom ${escapeAttr(tom)}.</p>
<h3>I. O Que a Palavra Diz</h3>
<p>Leia o texto no contexto original e anote os elementos-chave da passagem (autor, destinatários, situação).</p>
<h3>II. Aplicação Para Hoje</h3>
<ul><li>Relacione o texto com a realidade de ${escapeAttr(d.publico_alvo)}</li><li>Defina uma prática concreta para a semana</li></ul>
<h3>Conclusão</h3>
<p>Encerre retomando o tema central e concluindo em oração.</p>
<h3>Referências para Estudo</h3>
<ul><li>Referências cruzadas do texto principal (complete após estudo)</li></ul>
${d.observacoes ? `<h3>Observações do pastor</h3><p>${escapeAttr(d.observacoes)}</p>` : ""}`;
  };

  const escapeAttr = (v: string): string =>
    String(v).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c] || c));

  const extractTitleFromResponse = (html: string): string => {
    const match = html.match(/<h2>(.*?)<\/h2>/);
    return match ? match[1] : "Novo Sermão";
  };

  const stripHtml = (html: string): string => {
    return html.replace(/<[^>]*>/g, '').substring(0, 500);
  };

  const generateTags = (tema: string, texto: string): string[] => {
    const tags: string[] = [];
    tags.push(tema.toLowerCase());
    
    const livro = texto.split(' ')[0].toLowerCase();
    tags.push(livro);
    
    return tags;
  };

  return (
    <>
      <SheetHeader>
        <SheetTitle className="flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-purple-500" />
          Gerar Sermão com IA
        </SheetTitle>
        <SheetDescription>
          Crie um sermão estruturado usando Inteligência Artificial
        </SheetDescription>
      </SheetHeader>

      <div className="space-y-4 py-6 overflow-y-auto max-h-[calc(95vh-180px)]">
        {/* Campos Obrigatórios */}
        <div className="space-y-4 p-4 bg-blue-50 dark:bg-blue-950/20 rounded-lg border border-blue-200 dark:border-blue-900">
          <p className="text-sm">Campos obrigatórios</p>
          
          <div className="space-y-2">
            <Label htmlFor="texto-biblico">
              Texto Bíblico <span className="text-red-500">*</span>
            </Label>
            <Input
              id="texto-biblico"
              placeholder="Ex: Marcos 11:22-24"
              value={formData.texto_biblico}
              onChange={(e) => handleInputChange("texto_biblico", e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="tema">
              Tema Central <span className="text-red-500">*</span>
            </Label>
            <Input
              id="tema"
              placeholder="Ex: Fé, Amor, Santidade"
              value={formData.tema}
              onChange={(e) => handleInputChange("tema", e.target.value)}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="tipo-sermao">
                Tipo <span className="text-red-500">*</span>
              </Label>
              <Select value={formData.tipo_sermao} onValueChange={(value) => handleInputChange("tipo_sermao", value)}>
                <SelectTrigger id="tipo-sermao">
                  <SelectValue placeholder="Escolha" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Expositivo">Expositivo</SelectItem>
                  <SelectItem value="Temático">Temático</SelectItem>
                  <SelectItem value="Textual">Textual</SelectItem>
                  <SelectItem value="Narrativo">Narrativo</SelectItem>
                  <SelectItem value="Evangelístico">Evangelístico</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="publico">
                Público <span className="text-red-500">*</span>
              </Label>
              <Select value={formData.publico_alvo} onValueChange={(value) => handleInputChange("publico_alvo", value)}>
                <SelectTrigger id="publico">
                  <SelectValue placeholder="Escolha" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Geral">Geral</SelectItem>
                  <SelectItem value="Igreja Local">Igreja Local</SelectItem>
                  <SelectItem value="Jovens">Jovens</SelectItem>
                  <SelectItem value="Adultos">Adultos</SelectItem>
                  <SelectItem value="Idosos">Idosos</SelectItem>
                  <SelectItem value="Crianças">Crianças</SelectItem>
                  <SelectItem value="Não Crentes">Não Crentes</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>

        {/* Campos Opcionais */}
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">Campos opcionais (para personalização)</p>
          
          <div className="space-y-2">
            <Label htmlFor="titulo-custom">Título Personalizado (opcional)</Label>
            <Input
              id="titulo-custom"
              placeholder="Deixe em branco para a IA sugerir"
              value={formData.titulo}
              onChange={(e) => handleInputChange("titulo", e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="tom">Tom do Sermão (opcional)</Label>
            <Select value={formData.tom} onValueChange={(value) => handleInputChange("tom", value)}>
              <SelectTrigger id="tom">
                <SelectValue placeholder="Selecione o tom" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Encorajador">Encorajador</SelectItem>
                <SelectItem value="Desafiador">Desafiador</SelectItem>
                <SelectItem value="Consolador">Consolador</SelectItem>
                <SelectItem value="Evangelístico">Evangelístico</SelectItem>
                <SelectItem value="Profético">Profético</SelectItem>
                <SelectItem value="Pastoral">Pastoral</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="observacoes">Observações Especiais</Label>
            <Textarea
              id="observacoes"
              placeholder="Ex: Incluir ilustrações sobre família, enfatizar aplicação prática, usar linguagem jovem..."
              rows={4}
              value={formData.observacoes}
              onChange={(e) => handleInputChange("observacoes", e.target.value)}
            />
          </div>
        </div>

        {/* Dicas */}
        <div className="bg-muted/30 rounded-lg p-4 space-y-2">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-[#95C121]" />
            <p className="text-sm">Dicas para melhores resultados</p>
          </div>
          <ul className="text-xs text-muted-foreground space-y-1 ml-6">
            <li>• Seja específico no tema central do sermão</li>
            <li>• Indique o contexto do público-alvo</li>
            <li>• Use as observações para personalizar o conteúdo</li>
            <li>• Após gerar, você pode editar e refinar o texto</li>
            <li>• A IA é uma ferramenta de auxílio, sempre revise o conteúdo teológico</li>
          </ul>
        </div>

        {erro && (
          <div role="alert" className="bg-red-50 dark:bg-red-950/20 rounded-lg p-4 space-y-1 border border-red-200 dark:border-red-900">
            <p className="text-sm flex items-center gap-2 font-medium text-red-700 dark:text-red-400">
              <AlertTriangle className="h-4 w-4" aria-hidden="true" />Não foi possível gerar
            </p>
            <p className="text-xs text-red-700/90 dark:text-red-400/90">{erro}</p>
            <p className="text-xs text-muted-foreground">Use o botão “Tentar novamente” — a requisição é reenviada com os mesmos campos.</p>
          </div>
        )}

        {/* Guardrail: conteúdo gerado por IA exige revisão do pastor */}
        <div className="bg-amber-50 dark:bg-amber-950/20 rounded-lg p-4 space-y-1 border border-amber-200 dark:border-amber-900">
          <p className="text-sm flex items-center gap-2 font-medium">
            <AlertTriangle className="h-4 w-4 text-amber-600" aria-hidden="true" />Revisão obrigatória
          </p>
          <p className="text-xs text-muted-foreground">
            Todo conteúdo gerado é marcado como <strong>gerado por IA</strong> e só pode ser pregado ou
            publicado depois da sua revisão. Nada sai do app sem revisão explícita.
          </p>
        </div>
      </div>

      <SheetFooter className="gap-2">
        <Button variant="outline" onClick={onCancel} disabled={loading} className="flex-1">
          Cancelar
        </Button>
        <Button
          onClick={generateSermonWithAI}
          disabled={loading}
          className="flex-1 bg-[#002645] hover:bg-[#95C121]"
        >
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              Gerando...
            </>
          ) : (
            <>
              <Sparkles className="w-4 h-4 mr-2" />
              {erro ? "Tentar novamente" : "Gerar Sermão"}
            </>
          )}
        </Button>
      </SheetFooter>
    </>
  );
}
