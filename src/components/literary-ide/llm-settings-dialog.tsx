'use client';

import { useState, useEffect } from 'react';
import { projectsApi } from '@/lib/api';
import type { Project } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Loader2, Settings, Eye, EyeOff } from 'lucide-react';
import { toast } from 'sonner';

interface LlmSettingsDialogProps {
  projectId: string;
  project: Project | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved?: () => void;
}

export function LlmSettingsDialog({
  projectId,
  project,
  open,
  onOpenChange,
  onSaved,
}: LlmSettingsDialogProps) {
  const [apiBase, setApiBase] = useState('');
  const [apiToken, setApiToken] = useState('');
  const [model, setModel] = useState('');
  const [showToken, setShowToken] = useState(false);
  const [saving, setSaving] = useState(false);

  // Load settings from project data
  useEffect(() => {
    if (project && open) {
      setApiBase(project.llmApiBase || '');
      setApiToken(project.llmApiToken || '');
      setModel(project.llmModel || '');
    }
  }, [project, open]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await projectsApi.update(projectId, {
        llmApiBase: apiBase.trim() || undefined,
        llmApiToken: apiToken.trim() || undefined,
        llmModel: model.trim() || undefined,
      });
      toast.success('Настройки LLM сохранены');
      onOpenChange(false);
      onSaved?.();
    } catch (err) {
      console.error('Failed to save LLM settings:', err);
      toast.error('Ошибка сохранения настроек');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Settings className="w-5 h-5 text-amber-600" />
            Настройки LLM
          </DialogTitle>
          <DialogDescription>
            Подключите вашу языковую модель для AI-анализа
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 mt-4">
          <div>
            <Label htmlFor="llm-api-base">API Base URL</Label>
            <Input
              id="llm-api-base"
              placeholder="https://api.openai.com/v1"
              value={apiBase}
              onChange={(e) => setApiBase(e.target.value)}
              className="mt-1.5"
            />
            <p className="text-[10px] text-muted-foreground mt-1">
              Адрес API-сервера (OpenAI-совместимый)
            </p>
          </div>

          <div>
            <Label htmlFor="llm-api-token">API Token</Label>
            <div className="relative mt-1.5">
              <Input
                id="llm-api-token"
                type={showToken ? 'text' : 'password'}
                placeholder="sk-..."
                value={apiToken}
                onChange={(e) => setApiToken(e.target.value)}
                className="pr-10"
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="absolute right-0 top-0 h-full px-3 hover:bg-transparent"
                onClick={() => setShowToken(!showToken)}
              >
                {showToken ? (
                  <EyeOff className="w-4 h-4 text-muted-foreground" />
                ) : (
                  <Eye className="w-4 h-4 text-muted-foreground" />
                )}
              </Button>
            </div>
            <p className="text-[10px] text-muted-foreground mt-1">
              Токен хранится локально в базе данных проекта
            </p>
          </div>

          <div>
            <Label htmlFor="llm-model">Модель</Label>
            <Input
              id="llm-model"
              placeholder="gpt-4o"
              value={model}
              onChange={(e) => setModel(e.target.value)}
              className="mt-1.5"
            />
            <p className="text-[10px] text-muted-foreground mt-1">
              Идентификатор модели (например, gpt-4o, claude-3-opus, deepseek-chat)
            </p>
          </div>

          <div className="flex gap-2 pt-2">
            <Button
              variant="outline"
              className="flex-1"
              onClick={() => onOpenChange(false)}
            >
              Отмена
            </Button>
            <Button
              className="flex-1 bg-amber-600 hover:bg-amber-700 text-white"
              onClick={handleSave}
              disabled={saving}
            >
              {saving ? (
                <>
                  <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
                  Сохранение...
                </>
              ) : (
                'Сохранить'
              )}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
