'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useAppStore } from '@/lib/store';
import { chaptersApi, aiApi } from '@/lib/api';
import type { Chapter } from '@/lib/types';
import { Loader2, Wand2, Save, FileText, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';

interface EditorProps {
  projectId: string;
  chapterId: string | null;
  onChapterUpdate: () => void;
}

export function Editor({ projectId, chapterId, onChapterUpdate }: EditorProps) {
  const [chapter, setChapter] = useState<Chapter | null>(null);
  const [content, setContent] = useState('');
  const [title, setTitle] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const saveTimerRef = useRef<NodeJS.Timeout | null>(null);
  const lastSavedContent = useRef('');
  const lastSavedTitle = useRef('');
  const { isExtracting, setIsExtracting } = useAppStore();

  const loadChapter = useCallback(async () => {
    if (!chapterId) {
      setChapter(null);
      setContent('');
      setTitle('');
      return;
    }
    setLoading(true);
    try {
      const data = await chaptersApi.get(chapterId);
      setChapter(data);
      setContent(data.content);
      setTitle(data.title);
      lastSavedContent.current = data.content;
      lastSavedTitle.current = data.title;
    } catch (err) {
      console.error('Failed to load chapter:', err);
    } finally {
      setLoading(false);
    }
  }, [chapterId]);

  useEffect(() => {
    loadChapter();
  }, [loadChapter]);

  const saveChapter = useCallback(async (newContent: string, newTitle: string) => {
    if (!chapterId) return;
    if (newContent === lastSavedContent.current && newTitle === lastSavedTitle.current) return;

    setSaving(true);
    try {
      const wordCount = newContent.trim().split(/\s+/).filter(Boolean).length;
      const updated = await chaptersApi.update(chapterId, {
        content: newContent,
        title: newTitle,
        wordCount,
      });
      lastSavedContent.current = newContent;
      lastSavedTitle.current = newTitle;
      setChapter(updated);
      onChapterUpdate();
    } catch (err) {
      console.error('Failed to save chapter:', err);
      toast.error('Ошибка сохранения');
    } finally {
      setSaving(false);
    }
  }, [chapterId, onChapterUpdate]);

  const handleContentChange = (value: string) => {
    setContent(value);
    // Auto-save with debounce
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      saveChapter(value, title);
    }, 1500);
  };

  const handleTitleChange = (value: string) => {
    setTitle(value);
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      saveChapter(content, value);
    }, 1500);
  };

  const handleExtract = async () => {
    if (!chapterId || !content.trim()) {
      toast.error('Сначала напишите текст главы');
      return;
    }
    setExtracting(true);
    setIsExtracting(true);
    try {
      // Save first
      await saveChapter(content, title);
      const result = await aiApi.extract({ projectId, chapterId });
      let msg = result.truncated
        ? 'Карта обновлена! Текст был слишком длинный — проанализирована первая часть.'
        : 'Карта романа обновлена! Персонажи, локации, конфликты извлечены.';
      if (result.merged && result.merged > 0) {
        msg += ` (${result.merged} ${result.merged === 1 ? 'сущность обновлена' : result.merged < 5 ? 'сущности обновлены' : 'сущностей обновлено'} вместо дублирования)`;
      }
      toast.success(msg);
      onChapterUpdate();
    } catch (err) {
      console.error('Extraction failed:', err);
      const message = err instanceof Error ? err.message : 'Ошибка извлечения данных';
      toast.error(message);
    } finally {
      setExtracting(false);
      setIsExtracting(false);
    }
  };

  const handleManualSave = () => {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveChapter(content, title);
    toast.success('Сохранено');
  };

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, []);

  if (!chapterId) {
    return (
      <div className="flex-1 flex items-center justify-center bg-background">
        <div className="text-center">
          <div className="w-16 h-16 rounded-2xl bg-muted flex items-center justify-center mx-auto mb-4">
            <FileText className="w-8 h-8 text-muted-foreground/40" />
          </div>
          <p className="text-muted-foreground mb-1">Выберите главу для редактирования</p>
          <p className="text-sm text-muted-foreground/60">Или создайте новую в боковой панели</p>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center bg-background">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const wordCount = content.trim().split(/\s+/).filter(Boolean).length;
  const charCount = content.length;

  return (
    <div className="flex-1 flex flex-col bg-background h-full min-w-0">
      {/* Editor Header */}
      <div className="flex items-center gap-3 px-4 md:px-6 py-3 border-b border-border flex-wrap">
        <input
          type="text"
          value={title}
          onChange={(e) => handleTitleChange(e.target.value)}
          className="flex-1 min-w-0 text-lg font-semibold bg-transparent border-none outline-none placeholder:text-muted-foreground/40"
          placeholder="Название главы..."
        />
        <div className="flex items-center gap-1.5 md:gap-2 shrink-0">
          {saving && (
            <span className="text-xs text-muted-foreground flex items-center gap-1">
              <Loader2 className="w-3 h-3 animate-spin" />
              <span className="hidden sm:inline">Сохранение...</span>
            </span>
          )}
          <Badge variant="outline" className="text-xs hidden sm:inline-flex">
            {wordCount} слов
          </Badge>
          <Badge variant="outline" className="text-xs hidden md:inline-flex">
            {charCount} симв.
          </Badge>
          <Button
            variant="ghost"
            size="sm"
            className="gap-1 h-7 px-2"
            onClick={handleManualSave}
          >
            <Save className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Сохранить</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="gap-1.5 border-amber-500/30 text-amber-600 hover:bg-amber-500/10 h-7 px-2"
            onClick={handleExtract}
            disabled={extracting || isExtracting || !content.trim()}
          >
            {extracting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" />
            )}
            <span className="hidden sm:inline">Извлечь</span>
          </Button>
        </div>
      </div>

      {/* Editor Area */}
      <div className="flex-1 overflow-hidden">
        <Textarea
          value={content}
          onChange={(e) => handleContentChange(e.target.value)}
          className="w-full h-full resize-none border-0 rounded-none focus-visible:ring-0 p-6 text-base leading-relaxed placeholder:text-muted-foreground/30 font-[inherit]"
          placeholder="Начните писать здесь... Пусть слова текут, а AI позаботится об остальном."
          style={{ minHeight: '100%' }}
        />
      </div>
    </div>
  );
}
