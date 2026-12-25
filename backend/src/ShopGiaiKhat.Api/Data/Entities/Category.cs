namespace ShopGiaiKhat.Api.Data.Entities;

public class Category
{
    public int Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public string Slug { get; set; } = string.Empty;
    public int ProductGroupId { get; set; }

    public ProductGroup ProductGroup { get; set; } = null!;
    public ICollection<Product> Products { get; set; } = new List<Product>();
}
