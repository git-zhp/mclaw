import { useState, useEffect } from 'react';
import { BookOpen, X, ChevronRight, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useTranslation } from 'react-i18next';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { invokeIpc } from '@/lib/api-client';

interface MemoryFile {
  path: string;
  name: string;
  workspace: string;
  mtime: number;
}

export function MemoryViewer() {
  const { t } = useTranslation('chat');
  const [open, setOpen] = useState(false);
  const [files, setFiles] = useState<MemoryFile[]>([]);
  const [selectedFile, setSelectedFile] = useState<MemoryFile | null>(null);
  const [content, setContent] = useState<string>('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (open) {
      loadFiles();
    } else {
      setSelectedFile(null);
      setContent('');
    }
  }, [open]);

  const loadFiles = async () => {
    setLoading(true);
    try {
      const result = await invokeIpc<MemoryFile[]>('memory:list');
      setFiles(result || []);
    } catch (err) {
      console.error('Failed to load memory files:', err);
    } finally {
      setLoading(false);
    }
  };

  const openFile = async (file: MemoryFile) => {
    setSelectedFile(file);
    setLoading(true);
    try {
      const text = await invokeIpc<string>('memory:read', file.path);
      setContent(text);
    } catch (err) {
      console.error('Failed to read memory file:', err);
      setContent('Failed to load memory content.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Tooltip>
        <TooltipTrigger asChild>
          <DialogTrigger asChild>
            <Button variant="ghost" size="icon" className="h-8 w-8 text-primary">
              <BookOpen className="h-4 w-4" />
            </Button>
          </DialogTrigger>
        </TooltipTrigger>
        <TooltipContent>
          <p>查看记忆 (Memory Viewer)</p>
        </TooltipContent>
      </Tooltip>
      
      <DialogContent className="max-w-3xl h-[80vh] flex flex-col p-0 overflow-hidden">
        <DialogHeader className="px-6 py-4 border-b flex flex-row items-center shrink-0">
          {selectedFile ? (
            <Button 
              variant="ghost" 
              size="icon" 
              className="h-8 w-8 mr-2 -ml-2" 
              onClick={() => setSelectedFile(null)}
            >
              <ArrowLeft className="h-4 w-4" />
            </Button>
          ) : null}
          <DialogTitle className="flex-1">
            {selectedFile ? selectedFile.name : 'OpenClaw 记忆记录'}
          </DialogTitle>
        </DialogHeader>

        <div className="flex-1 overflow-hidden flex flex-col">
          {loading && !selectedFile && files.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-muted-foreground">
              加载中...
            </div>
          ) : selectedFile ? (
            <ScrollArea className="flex-1 p-6">
              <div className="prose dark:prose-invert max-w-none prose-sm">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>
                  {content || '无内容'}
                </ReactMarkdown>
              </div>
            </ScrollArea>
          ) : files.length > 0 ? (
            <ScrollArea className="flex-1">
              <div className="flex flex-col">
                {files.map((file, idx) => (
                  <button
                    key={idx}
                    onClick={() => openFile(file)}
                    className="flex items-center justify-between px-6 py-4 hover:bg-muted/50 border-b last:border-0 transition-colors text-left"
                  >
                    <div>
                      <div className="font-medium">{file.name}</div>
                      <div className="text-xs text-muted-foreground mt-1">
                        Workspace: {file.workspace} • {new Date(file.mtime).toLocaleString()}
                      </div>
                    </div>
                    <ChevronRight className="h-4 w-4 text-muted-foreground" />
                  </button>
                ))}
              </div>
            </ScrollArea>
          ) : (
            <div className="flex-1 flex items-center justify-center text-muted-foreground">
              暂无记忆记录
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
