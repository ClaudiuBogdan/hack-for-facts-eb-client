import { useCallback, useState, memo } from "react";
import { Button } from "@/components/ui/button";
import { TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input as UITextInput } from "@/components/ui/input";
import { MoreHorizontal, Pencil, Tag, Trash2, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { CategoryNameError, chartsStore, type ChartCategory } from "@/components/charts/local-store/charts-store";
import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";

type ActiveTab = "all" | "favorites" | `category:${string}`;

type ChartCategoriesProps = {
  readonly categories: readonly ChartCategory[];
  readonly activeTab: ActiveTab;
  onChangeActiveTab: (tab: ActiveTab) => void;
  onCategoriesChange: (next: readonly ChartCategory[]) => void;
  refreshCharts: () => void;
};

export const ChartCategories = memo(function ChartCategories({
  categories,
  activeTab,
  onChangeActiveTab,
  onCategoriesChange,
  refreshCharts,
}: ChartCategoriesProps) {
  const [isCreateCategoryOpen, setIsCreateCategoryOpen] = useState(false);
  const [isRenameCategoryOpen, setIsRenameCategoryOpen] = useState(false);
  const [renameCategoryId, setRenameCategoryId] = useState<string | null>(null);
  const [renameCategoryName, setRenameCategoryName] = useState("");
  const [newCategoryName, setNewCategoryName] = useState("");

  const handleCreateCategory = useCallback(async () => {
    const name = newCategoryName.trim();
    if (!name) {
      toast.error(t`Enter a category name`);
      return;
    }
    try {
      const created = await chartsStore.createCategory(name);
      onCategoriesChange(await chartsStore.loadCategories());
      setIsCreateCategoryOpen(false);
      setNewCategoryName("");
      onChangeActiveTab(`category:${created.id}`);
      toast.success(t`Category created`);
    } catch (err: unknown) {
      toast.error(err instanceof CategoryNameError ? err.message : t`Failed to create category`);
    }
  }, [newCategoryName, onCategoriesChange, onChangeActiveTab]);

  const openRenameCategory = useCallback(
    (id: string) => {
      const current = categories.find((c) => c.id === id);
      if (!current) return;
      setRenameCategoryId(id);
      setRenameCategoryName(current.name);
      setIsRenameCategoryOpen(true);
    },
    [categories]
  );

  const submitRenameCategory = useCallback(async () => {
    const id = renameCategoryId;
    const name = renameCategoryName.trim();
    if (!id) return;
    if (!name) {
      toast.error(t`Enter a category name`);
      return;
    }
    try {
      await chartsStore.renameCategory(id, name);
      onCategoriesChange(await chartsStore.loadCategories());
      setIsRenameCategoryOpen(false);
      toast.success(t`Category renamed`);
    } catch {
      toast.error(t`Failed to rename the category`);
    }
  }, [renameCategoryId, renameCategoryName, onCategoriesChange]);

  const handleDeleteCategory = useCallback(
    async (id: string) => {
      const current = categories.find((c) => c.id === id);
      if (!current) return;
      try {
        await chartsStore.deleteCategory(id);
      } catch {
        toast.error(t`Failed to delete the category`);
        return;
      }
      refreshCharts(); // the charts lose the category, and the list its tab: one read brings both
      if (activeTab === `category:${id}`) onChangeActiveTab("all");
      toast.success(t`Category deleted`);
    },
    [categories, activeTab, onChangeActiveTab, refreshCharts]
  );

  return (
    <>
      {categories.map((cat) => (
        <CategoryTab
          key={cat.id}
          category={cat}
          selected={activeTab === `category:${cat.id}`}
          onRename={() => openRenameCategory(cat.id)}
          onDelete={() => handleDeleteCategory(cat.id)}
          onSelect={() => onChangeActiveTab(`category:${cat.id}`)}
        />
      ))}
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="ml-1 h-7 w-7"
        onClick={() => setIsCreateCategoryOpen(true)}
        aria-label={t`New category`}
        title={t`New category`}
      >
        <Plus className="h-4 w-4" />
      </Button>

      <Dialog open={isCreateCategoryOpen} onOpenChange={setIsCreateCategoryOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle><Trans>New category</Trans></DialogTitle>
            <DialogDescription>
              <Trans>Group charts in a category. Find it in the search with #name.</Trans>
            </DialogDescription>
          </DialogHeader>
          <div className="py-2">
            <UITextInput
              autoFocus
              value={newCategoryName}
              onChange={(e) => setNewCategoryName(e.currentTarget.value)}
              placeholder={t`Category name`}
            />
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setIsCreateCategoryOpen(false)}>
              <Trans>Cancel</Trans>
            </Button>
            <Button onClick={handleCreateCategory}><Trans>Create</Trans></Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={isRenameCategoryOpen} onOpenChange={setIsRenameCategoryOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle><Trans>Rename category</Trans></DialogTitle>
            <DialogDescription>
              <Trans>Change the category's name. Find it in the search with #name.</Trans>
            </DialogDescription>
          </DialogHeader>
          <div className="py-2">
            <UITextInput
              autoFocus
              value={renameCategoryName}
              onChange={(e) => setRenameCategoryName(e.currentTarget.value)}
              placeholder={t`Category name`}
            />
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setIsRenameCategoryOpen(false)}>
              <Trans>Cancel</Trans>
            </Button>
            <Button onClick={submitRenameCategory}><Trans>Save</Trans></Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
});

type CategoryTabProps = {
  category: ChartCategory;
  onRename: () => void;
  onDelete: () => void;
  onSelect: () => void;
  selected: boolean;
};

function CategoryTab({ category, selected, onRename, onDelete, onSelect }: CategoryTabProps) {
  return (
    <div
      className={cn(
        "inline-flex items-center border-1 rounded-md",
        selected &&
          "bg-background border shadow-md data-[state=active]:bg-background data-[state=active]:border data-[state=active]:shadow-md"
      )}
    >
      <TabsTrigger
        value={`category:${category.id}`}
        className="flex items-center gap-1 h-7 px-2 text-xs data-[state=active]:bg-background data-[state=active]:border-none data-[state=active]:shadow-none"
        onClick={onSelect}
      >
        <Tag className="h-3.5 w-3.5" />
        {category.name}
      </TabsTrigger>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" className="ml-1 h-7 w-7">
            <MoreHorizontal className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuItem onClick={onRename}>
            <Pencil className="h-4 w-4" /> <Trans>Rename</Trans>
          </DropdownMenuItem>
          <DropdownMenuSub>
            <DropdownMenuSubTrigger className="text-destructive">
              <Trash2 className="h-4 w-4" /> <Trans>Delete</Trans>
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent>
              <DropdownMenuItem className="text-destructive" onClick={onDelete}>
                <Trans>Confirm delete</Trans>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem><Trans>Cancel</Trans></DropdownMenuItem>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}


