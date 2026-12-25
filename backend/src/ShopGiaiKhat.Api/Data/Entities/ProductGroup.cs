namespace ShopGiaiKhat.Api.Data.Entities;

public class ProductGroup
{
    public int Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public string Slug { get; set; } = string.Empty;
    public int DisplayOrder { get; set; }

    public ICollection<Category> Categories { get; set; } = new List<Category>();
}
