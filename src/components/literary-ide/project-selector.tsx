'use client';

import { useState, useEffect, useCallback } from 'react';
import { projectsApi } from '@/lib/api';
import { useAppStore } from '@/lib/store';
import type { Project } from '@/lib/types';
import { BookOpen, Plus, Trash2, ChevronRight, Pen, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { motion, AnimatePresence } from 'framer-motion';

export function ProjectSelector() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newGenre, setNewGenre] = useState('');
  const [creating, setCreating] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const { setCurrentProjectId } = useAppStore();

  const loadProjects = useCallback(async () => {
    try {
      const data = await projectsApi.list();
      setProjects(data);
    } catch (err) {
      console.error('Failed to load projects:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  const handleCreate = async () => {
    if (!newTitle.trim()) return;
    setCreating(true);
    try {
      const project = await projectsApi.create({
        title: newTitle.trim(),
        description: newDesc.trim(),
        genre: newGenre.trim(),
      });
      setCurrentProjectId(project.id);
    } catch (err) {
      console.error('Failed to create project:', err);
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await projectsApi.delete(id);
      setProjects((prev) => prev.filter((p) => p.id !== id));
    } catch (err) {
      console.error('Failed to delete project:', err);
    }
  };

  const genreColors: Record<string, string> = {
    'Фантастика': 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20',
    'Детектив': 'bg-amber-500/10 text-amber-600 border-amber-500/20',
    'Роман': 'bg-rose-500/10 text-rose-600 border-rose-500/20',
    'Триллер': 'bg-red-500/10 text-red-600 border-red-500/20',
    'Драма': 'bg-violet-500/10 text-violet-600 border-violet-500/20',
    'Фэнтези': 'bg-teal-500/10 text-teal-600 border-teal-500/20',
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-4xl"
      >
        {/* Header */}
        <div className="text-center mb-12">
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.1 }}
            className="inline-flex items-center gap-3 mb-6"
          >
            <div className="w-14 h-14 rounded-2xl bg-[#0b1120] border border-cyan-400/20 flex items-center justify-center shadow-[0_0_24px_rgba(34,211,238,0.35)] overflow-hidden">
              <svg viewBox="0 0 64 64" className="w-10 h-10"><defs><linearGradient id="writegrad2" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor="#22d3ee" /><stop offset="50%" stopColor="#a78bfa" /><stop offset="100%" stopColor="#f472b6" /></linearGradient></defs><path d="M18 12h22l8 9v31a5 5 0 0 1-5 5H18a5 5 0 0 1-5-5V17a5 5 0 0 1 5-5z" fill="none" stroke="url(#writegrad2)" strokeWidth="3" opacity="0.8" /><path d="M40 13v9h9" fill="none" stroke="url(#writegrad2)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /><path d="M21 42c10-2 18-9 24-23 2 12-3 25-16 30" fill="none" stroke="url(#writegrad2)" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" /><path d="M28 50l-9 3 3-9" fill="url(#writegrad2)" /></svg>
            </div>
          </motion.div>
          <h1 className="text-4xl font-bold tracking-tight mb-3">
            Literary IDE
          </h1>
          <p className="text-muted-foreground text-lg max-w-xl mx-auto">
            Книга — это не файл. Это проект с картой персонажей, конфликтов и сюжетных линий.
            А AI — твоя редакционная коллегия.
          </p>
        </div>

        {/* Projects Grid */}
        <div className="mb-8">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-medium text-muted-foreground uppercase tracking-wider">Проекты</h2>
            <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
              <DialogTrigger asChild>
                <Button size="sm" className="gap-2 bg-amber-600 hover:bg-amber-700 text-white">
                  <Plus className="w-4 h-4" />
                  Новый проект
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Создать новый проект</DialogTitle>
                </DialogHeader>
                <div className="space-y-4 mt-4">
                  <div>
                    <label className="text-sm font-medium mb-1.5 block">Название</label>
                    <Input
                      placeholder="Название книги..."
                      value={newTitle}
                      onChange={(e) => setNewTitle(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleCreate()}
                    />
                  </div>
                  <div>
                    <label className="text-sm font-medium mb-1.5 block">Жанр</label>
                    <Input
                      placeholder="Фантастика, Детектив, Роман..."
                      value={newGenre}
                      onChange={(e) => setNewGenre(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="text-sm font-medium mb-1.5 block">Описание</label>
                    <Textarea
                      placeholder="О чём эта книга..."
                      value={newDesc}
                      onChange={(e) => setNewDesc(e.target.value)}
                      rows={3}
                    />
                  </div>
                  <Button
                    onClick={handleCreate}
                    disabled={!newTitle.trim() || creating}
                    className="w-full bg-amber-600 hover:bg-amber-700 text-white"
                  >
                    {creating ? 'Создание...' : 'Создать проект'}
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-40 rounded-xl bg-muted animate-pulse" />
              ))}
            </div>
          ) : projects.length === 0 ? (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="text-center py-16 border-2 border-dashed border-muted-foreground/20 rounded-xl"
            >
              <BookOpen className="w-12 h-12 mx-auto mb-4 text-muted-foreground/40" />
              <p className="text-muted-foreground mb-1">Пока нет проектов</p>
              <p className="text-sm text-muted-foreground/60 mb-4">Создайте первый — начните писать</p>
              <Button
                variant="outline"
                className="gap-2 border-amber-500/30 text-amber-600 hover:bg-amber-500/10"
                onClick={async () => {
                  setSeeding(true);
                  try {
                    const res = await fetch('/api/seed', { method: 'POST' });
                    const data = await res.json();
                    if (data.projectId) {
                      setCurrentProjectId(data.projectId);
                    } else {
                      loadProjects();
                    }
                  } catch (err) {
                    console.error('Failed to seed:', err);
                  } finally {
                    setSeeding(false);
                  }
                }}
                disabled={seeding}
              >
                <Sparkles className="w-4 h-4" />
                {seeding ? 'Загрузка демо...' : 'Загрузить демо-проект'}
              </Button>
            </motion.div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <AnimatePresence>
                {projects.map((project, index) => (
                  <motion.div
                    key={project.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: index * 0.05 }}
                    onClick={() => setCurrentProjectId(project.id)}
                    className="group relative p-5 rounded-xl border border-border bg-card hover:border-amber-500/40 hover:shadow-lg hover:shadow-amber-500/5 cursor-pointer transition-all duration-200"
                  >
                    <div className="flex items-start justify-between mb-3">
                      <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-amber-500/20 to-orange-500/20 flex items-center justify-center">
                        <BookOpen className="w-5 h-5 text-amber-600" />
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="opacity-0 group-hover:opacity-100 h-8 w-8 text-muted-foreground hover:text-destructive transition-opacity"
                        onClick={(e) => handleDelete(project.id, e)}
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                    <h3 className="font-semibold text-base mb-1 line-clamp-1">{project.title}</h3>
                    {project.genre && (
                      <span className={`inline-block text-xs px-2 py-0.5 rounded-full border mb-2 ${genreColors[project.genre] || 'bg-muted text-muted-foreground border-border'}`}>
                        {project.genre}
                      </span>
                    )}
                    {project.description && (
                      <p className="text-sm text-muted-foreground line-clamp-2 mb-3">{project.description}</p>
                    )}
                    <div className="flex items-center text-xs text-muted-foreground">
                      <ChevronRight className="w-3 h-3 mr-1 group-hover:translate-x-0.5 transition-transform" />
                      Открыть проект
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
}
